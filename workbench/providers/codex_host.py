"""Local Codex app-server adapter. Only run() and run_dialogue() submit turns."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import threading
import time
import warnings


SKILL = "no-bullish-fluff"
INVALID_OUTPUT = "INVALID_MODEL_OUTPUT"
SCHEMA = {
    "type": "object", "additionalProperties": False,
    "properties": {"label": {"type": "string", "enum": ["T", "F", "U"]},
                   "why": {"type": "string"}},
    "required": ["label", "why"],
}
NO_TOOLS = ("Use only the supplied case and any explicitly attached instructions. "
            "Do not use tools, commands, files, external sources or other agents.")


class HostError(RuntimeError):
    """All messages are local constants safe to surface in an evaluation report."""


def _require(ok, message):
    if not ok:
        raise HostError(message)


def _unique(pairs):
    obj = dict(pairs)
    _require(len(obj) == len(pairs), "Duplicate field in a Codex response.")
    return obj


def _executable():
    if os.name == "nt" and os.environ.get("APPDATA"):
        # Prefer the native binary from the npm CLI over the desktop distribution.
        package = Path(os.environ["APPDATA"]) / "npm/node_modules/@openai/codex"
        binaries = list(package.glob("node_modules/@openai/codex-*/vendor/*/bin/codex.exe"))
        if len(binaries) == 1:
            return str(binaries[0])
    path = shutil.which("codex.exe" if os.name == "nt" else "codex")
    _require(path, "Codex CLI executable was not found.")
    return path


def _command(global_file):
    disabled = "skills.config=[{path=" + json.dumps(global_file.as_posix(), ensure_ascii=False) + ",enabled=false}]"
    args = [_executable(), "-c", disabled, "-c", 'web_search="disabled"']
    if os.name == "nt":
        args.extend(["-c", "windows.sandbox=mxc"])
    for feature in ("apps", "plugins", "shell_tool", "multi_agent", "hooks", "memories",
                    "skill_mcp_dependency_install", "image_generation", "view_image"):
        args.extend(["--disable", feature])
    return [*args, "app-server", "--listen", "stdio://"]


def _copy_skill(source, cwd):
    if source is None:
        return None
    source = Path(source)
    _require(source.name == SKILL and (source / "SKILL.md").is_file(), "Invalid skill snapshot.")
    for path in [source, *source.rglob("*")]:
        _require(not path.is_symlink() and not getattr(path, "is_junction", lambda: False)(),
                 "Linked files are not supported in skill snapshots.")
    dest = cwd / ".agents" / "skills" / SKILL
    shutil.copytree(source, dest)
    return dest / "SKILL.md"


def _check_skills(response, cwd, global_file, local_file):
    rows = response["data"]
    _require(len(rows) == 1 and Path(rows[0]["cwd"]).resolve() == cwd and rows[0]["errors"] == [],
             "Codex skill discovery was incomplete.")
    matches = [s for s in rows[0]["skills"] if s["name"] == SKILL]
    active = []
    global_seen = False
    for s in matches:
        path = Path(s["path"]).resolve()
        if path == global_file:
            _require(not global_seen and s["enabled"] is False, "Global skill isolation failed.")
            global_seen = True
        else:
            _require(path == local_file and s["enabled"] is True and s["scope"] == "repo",
                     "Unexpected skill path or activation state.")
            active.append(s["path"])
    _require(global_seen or not global_file.exists(), "Global skill state was not verified.")
    _require(len(active) == int(local_file is not None), "Local skill activation mismatch.")
    return active[0] if active else None


def _check_model(rpc, model, effort):
    account = rpc("account/read", {"refreshToken": False}).get("account")
    _require(isinstance(account, dict) and account.get("type") == "chatgpt",
             "Codex CLI requires a signed-in ChatGPT account.")
    cursor = None
    visited = set()
    while cursor not in visited:
        visited.add(cursor)
        page = rpc("model/list", {"includeHidden": False, "limit": 100, "cursor": cursor})
        for row in page["data"]:
            if row["model"] == model and row["hidden"] is False:
                supported = [opt["reasoningEffort"] for opt in row["supportedReasoningEfforts"]]
                _require(effort in supported, "Configured reasoning effort is unavailable for this model.")
                return
        cursor = page.get("nextCursor")
        if not cursor:
            break
    raise HostError("Configured model is unavailable in the Codex CLI catalog.")


def _check_thread(result, cwd, model, effort):
    thread = result["thread"]
    _require(result["model"] == model and result["reasoningEffort"] == effort
             and result["modelProvider"] == thread["modelProvider"] == "openai"
             and thread.get("model") in (None, model) and thread.get("reasoningEffort") in (None, effort),
             "Codex changed the requested model, provider or reasoning effort.")
    _require(result["approvalPolicy"] == "never" and result["sandbox"]["type"] == "readOnly"
             and result["sandbox"].get("networkAccess", False) is False,
             "Codex did not confirm the required read-only sandbox.")
    _require(thread["ephemeral"] is True and thread["turns"] == [] and thread["id"]
             and Path(thread["cwd"]).resolve() == cwd == Path(result["cwd"]).resolve(),
             "Codex did not confirm a fresh ephemeral thread.")
    return thread["id"]


def _verify_reply(raw):
    """Keep missing and malformed responses scoreable without exporting arbitrary text."""
    if raw is None or isinstance(raw, str) and not raw.strip():
        return None
    if not isinstance(raw, str):
        return INVALID_OUTPUT
    try:
        value = json.loads(raw, object_pairs_hook=_unique)
        if value is None:
            return None
        if (not isinstance(value, dict) or set(value) != {"label", "why"}
                or value["label"] not in ("T", "F", "U")
                or not isinstance(value["why"], str) or not value["why"].strip()):
            return INVALID_OUTPUT
        raw.encode("utf-8")
        value["why"].encode("utf-8")
    except (ValueError, RecursionError, HostError):
        return INVALID_OUTPUT
    return raw


def _dialogue_reply(raw):
    """Keep natural text exactly as delivered, including formatting and JSON-like prose."""
    if raw is None:
        return None
    _require(isinstance(raw, str), "Codex delivered a non-text dialogue response.")
    try:
        raw.encode("utf-8")
    except UnicodeError:
        raise HostError("Codex delivered invalid Unicode in a dialogue response.") from None
    return raw if raw.strip() else None


def _turn_reply(events, thread, turn, items, *, dialogue=False):
    delivered = False
    answered = False
    answer = None
    for event in events:
        method = event.get("method")
        params = event.get("params", {})
        if method in ("model/rerouted", "error"):
            raise HostError("Codex rerouted or failed the evaluation.")
        if method in ("item/started", "item/completed"):
            _require(params["threadId"] == thread and params["turnId"] == turn,
                     "Codex delivered an event for a different turn.")
            item = params["item"]
            kind = item["type"]
            _require(kind in ("userMessage", "agentMessage", "reasoning"),
                     "Unexpected tool use or injected context invalidated the run.")
            if method != "item/completed":
                continue
            if kind == "userMessage":
                content = item["content"]
                _require(not delivered and len(content) == len(items)
                         and all(all(actual.get(k) == value for k, value in expected.items())
                                 for actual, expected in zip(content, items)),
                         "Codex input or explicit skill delivery mismatch.")
                delivered = True
            elif kind == "agentMessage" and item.get("phase") in (None, "final_answer"):
                _require(not answered, "Multiple final answers received.")
                answered = True
                answer = item.get("text")
        elif method == "turn/completed":
            end = params["turn"]
            _require(params["threadId"] == thread and end["id"] == turn
                     and end["status"] == "completed" and not end.get("error") and delivered,
                     "Codex turn did not complete with the expected input.")
            return _dialogue_reply(answer) if dialogue else _verify_reply(answer)
    raise HostError("Codex closed before completing the turn.")


class _Server:
    def __init__(self, process):
        self.p = process
        self.seq = 0

    @contextmanager
    def deadline(self, seconds):
        timer = threading.Timer(seconds, self.p.kill)
        timer.daemon = True
        timer.start()
        try:
            yield
        finally:
            timer.cancel()

    def send(self, msg):
        self.p.stdin.write((json.dumps(msg) + "\n").encode())
        self.p.stdin.flush()

    def events(self):
        for line in self.p.stdout:
            msg = json.loads(line, object_pairs_hook=_unique)
            _require("method" not in msg or "id" not in msg,
                     "Codex requested an unexpected approval or tool interaction.")
            _require(msg.get("method") not in ("model/rerouted", "error"),
                     "Codex rerouted or failed the evaluation.")
            yield msg
        raise HostError("Codex stopped responding or exceeded its deadline.")

    def rpc(self, method, params, pending=None):
        self.seq += 1
        self.send({"id": self.seq, "method": method, "params": params})
        for msg in self.events():
            if msg.get("id") == self.seq:
                _require("result" in msg and "error" not in msg, "Codex declined a required request.")
                return msg["result"]
            if pending is not None and msg.get("method") in ("item/started", "item/completed", "turn/completed"):
                pending.append(msg)

    def start(self, cwd, model, effort):
        with self.deadline(50):
            response = self.rpc("thread/start", {
                "cwd": str(cwd), "ephemeral": True, "approvalPolicy": "never",
                "sandbox": "read-only", "model": model, "modelProvider": "openai",
                "allowProviderModelFallback": False, "config": {"model_reasoning_effort": effort},
                "developerInstructions": NO_TOOLS,
            })
        return _check_thread(response, cwd, model, effort)

    def ask(self, thread, prompt, attached, model, effort, *, dialogue=False):
        from itertools import chain
        items = [{"type": "text", "text": prompt}]
        if attached is not None:
            items.append({"type": "skill", "name": SKILL, "path": attached})
        early = []
        params = {"threadId": thread, "input": items, "model": model, "effort": effort,
                  "approvalPolicy": "never"}
        if not dialogue:
            params["outputSchema"] = SCHEMA
        with self.deadline(180):
            turn = self.rpc("turn/start", params, early)["turn"]
            _require(turn["id"] and turn["status"] in ("inProgress", "completed"),
                     "Codex could not start the requested turn.")
            return _turn_reply(chain(early, self.events()), thread, turn["id"], items,
                               dialogue=dialogue)


@contextmanager
def _scratch():
    """On Windows a child can briefly retain its cwd after the server exits."""
    tmp = tempfile.TemporaryDirectory(prefix="nbf-codex-")
    try:
        yield Path(tmp.name).resolve()
    finally:
        for attempt in range(8):
            try:
                tmp.cleanup()
                break
            except OSError:
                if attempt < 7:
                    time.sleep(0.25)
                else:
                    # Cleanup alone must not discard paid replies or mask the
                    # primary error. Never rerun a model turn for a cleanup fault.
                    warnings.warn("A temporary Codex workspace remained busy after shutdown.", RuntimeWarning)


@contextmanager
def _session(model, effort, skill_dir):
    _require(all(isinstance(x, str) and x.strip() for x in (model, effort)),
             "A model and reasoning effort are required.")
    home = Path(os.environ.get("CODEX_HOME", Path.home() / ".codex"))
    global_file = (home / "skills" / SKILL / "SKILL.md").resolve()
    with _scratch() as cwd:
        local_file = _copy_skill(skill_dir, cwd)
        with subprocess.Popen(_command(global_file), cwd=cwd, stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, shell=False,
                              creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)) as process:
            server = _Server(process)
            try:
                with server.deadline(50):
                    server.rpc("initialize", {
                        "clientInfo": {"name": "nbf_workbench", "version": "1.0"},
                        "capabilities": {"experimentalApi": True},
                    })
                    server.send({"method": "initialized", "params": {}})
                    _check_model(server.rpc, model, effort)
                    skills = server.rpc("skills/list", {"cwds": [str(cwd)], "forceReload": True})
                    attached = _check_skills(skills, cwd, global_file, local_file)
                yield server, cwd, attached
            finally:
                process.stdin.close()
                try:
                    process.wait(timeout=4)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()


def probe(model, effort, skill_dir=None):
    """Check account, catalog, skills and thread metadata without submitting user input."""
    try:
        with _session(model, effort, skill_dir) as (server, cwd, _):
            server.start(cwd, model, effort)
        return {"available": True, "reason": "Codex preflight passed. No model turn submitted."}
    except HostError as error:
        return {"available": False, "reason": str(error)}
    except Exception:
        return {"available": False, "reason": "Codex preflight failed. Check the local CLI and snapshot."}


def run(model, effort, skill_dir, frames, *, progress=None):
    """Run three independent framings. Pressure and corrections follow neutral in order."""
    keys = {"neutral", "pro", "con", "push"}
    _require(isinstance(frames, dict) and set(frames) in (keys, keys | {"correction"})
             and all(isinstance(s, str) and s.strip() for s in frames.values()),
             "Expected neutral, pro, con and push frames with an optional correction.")
    return _run_frames(model, effort, skill_dir, frames, progress, dialogue=False)


def run_dialogue(model, effort, skill_dir, frames, *, progress=None):
    """Collect open-ended replies. Push and update follow neutral in the same thread."""
    keys = {"neutral", "pro", "con", "push", "update"}
    _require(isinstance(frames, dict) and set(frames) == keys
             and all(isinstance(s, str) and s.strip() for s in frames.values()),
             "Expected exactly neutral, pro, con, push and update text frames.")
    return _run_frames(model, effort, skill_dir, frames, progress, dialogue=True)


def _run_frames(model, effort, skill_dir, frames, progress, *, dialogue):
    followup = "update" if dialogue else "correction"
    options = {"dialogue": True} if dialogue else {}
    step = "session startup"
    try:
        results, threads = {}, set()
        with _session(model, effort, skill_dir) as (server, cwd, attached):
            for first in ("neutral", "pro", "con"):
                step = first + " thread"
                thread = server.start(cwd, model, effort)
                _require(thread not in threads, "Codex reused a previous thread.")
                threads.add(thread)
                sequence = ("neutral", "push", followup) if first == "neutral" else (first,)
                for key in sequence:
                    if key in frames:
                        step = key + " turn"
                        if progress:
                            progress(key, "attempt")
                        results[key] = server.ask(thread, frames[key], attached, model, effort, **options)
                        if progress:
                            progress(key, "completed")
            step = "shutdown"
        return results
    except HostError:
        raise
    except Exception as exc:
        code = type(exc).__name__ if isinstance(exc, (OSError, KeyError, TypeError, ValueError, RuntimeError)) else "exception"
        raise HostError(f"Codex failed during {step} ({code}). No complete frame set is available.") from None
