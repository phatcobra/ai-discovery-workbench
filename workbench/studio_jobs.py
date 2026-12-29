"""Dashboard development runs. Only fixed, validated bench.py actions reach a subprocess."""
import re
import subprocess
import sys
import threading
import time
from pathlib import Path

import bench
import studio_data

ROOT = Path(__file__).resolve().parent
LIMIT = 1
RUN_ID = r"[0-9]{8}T[0-9]{6}Z-[0-9a-f]{6}"


def exact(condition, message):
    if not condition:
        raise ValueError(message)


def make_plan(request, allow_live=False):
    exact(isinstance(request, dict) and set(request) == {"kind","provider","ids","repeat","candidate","revisions"},
          "Check your run selection.")
    kind, mode, keys, n = (request[k] for k in ("kind","provider","ids","repeat"))
    exact(type(n) is int and 1 <= n <= 5 and isinstance(keys,list) and all(type(k) is str for k in keys)
          and len(set(keys)) == len(keys) and isinstance(request["revisions"],dict), "Invalid selection or repeat count.")
    rules = kind == "rules"
    if rules:
        exact(mode == "local" and n == 1 and not keys, "Rules run once on both snapshots.")
    else:
        exact(kind in ("claim","dialogue") and mode in ("mock","replay","codex") and keys,
              "Choose at least one development case.")
    live = mode == "codex"
    if live:
        exact(allow_live and len(keys) == LIMIT and n == 1,
              "Live access requires explicit permission and is limited to one test and one repeat.")
    if mode == "replay":
        exact(n == 1, "Saved replies can be replayed once per run.")
    data = studio_data.state()
    exact(request["candidate"] == data["candidate"]["rev"], "Candidate changed. Refresh the dashboard before running.")
    private = {r["doc"]["case"]["id"]:r for r in data["personal"]}
    fixtures = {r["case"]["id"]:r for r in data["library"]}
    tests = []
    for key in keys:
        exact(re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_-]{0,63}",key), "Invalid test ID.")
        if key in private:
            row = private[key]
            exact(row["rev"] == request["revisions"].get(key), "A test changed. Refresh before running.")
            exact(mode != "mock", "Choose Replay for your own examples.")
            doc = row["doc"]
        else:
            exact(key in fixtures and mode != "replay", "Replay requires your own saved test.")
            doc = fixtures[key]
        exact(doc["kind"] == kind, "Use one type of test per run.")
        tests.append(doc["case"])
    turns = 0
    command = ["rules"] if rules else ["dialogues" if kind == "dialogue" else "dev",
              "--provider", mode, "--ids", ",".join(keys), "--repeat", str(n)]
    model = "No model"
    effort = "none"
    if live:
        cfg = bench.read(ROOT/"settings.json")
        model, effort = cfg["codex_model"],cfg["effort"]
        exact(isinstance(model,str) and re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.:-]{0,99}",model)
              and effort in ("minimal","low","medium","high","xhigh","max","ultra"),
              "The configured live model or effort is invalid.")
        turns = 15 if kind == "dialogue" or "update" in tests[0] else 12
        command.extend(["--model",model,"--effort",effort,"--max-turns",str(turns),"--live"])
    return command, {"provider":mode,"kind":kind,"ids":keys,"model":model,"effort":effort,"turns":turns,
                     "repeat":n,"total":16 if rules else 3*n*len(keys)}


class Runner:
    def __init__(self):
        self.lock = threading.RLock()
        self.current = {"state":"idle"}

    def status(self):
        with self.lock:
            state = dict(self.current)
        if state["state"]=="running":
            state["seconds"]=int(time.monotonic()-state.pop("start"))
            if state.get("id"):
                folder = ROOT/"runs"/state["id"]/"invocations"
                state["started"] = sum(1 for _ in folder.glob("*")) if folder.is_dir() else 0
        return state

    def available(self):
        exact(self.current["state"] != "running","A run is already active. Wait for its result.")

    def start(self, body, allow_live=False):
        with self.lock:
            self.available()
            exact(isinstance(body,dict) and set(body)=={"plan","confirm"}, "Invalid run request.")
            args, info = make_plan(body["plan"],allow_live)
            if info["turns"]:
                exact(body["confirm"]==f'{info["model"]}/{info["effort"]}/{info["turns"]}/{info["ids"][0]}',
                      "Review the exact model, test and turn limit first.")
            else:
                exact(body["confirm"] is None,"Unexpected run confirmation.")
            self.current = dict(info,state="running",start=time.monotonic(),id=None)
            thread=threading.Thread(target=self._worker,args=(args,),daemon=True)
            thread.start()
            return self.status()

    def _worker(self,args):
        result = {"state":"blocked","message":"The run stopped. Check the local runner installation and inputs."}
        try:
            result = self._execute(args)
        except (OSError,ValueError,KeyError,TypeError,subprocess.SubprocessError):
            pass
        finally:
            with self.lock:
                self.current.pop("start",None)
                self.current.update(result)

    def _execute(self,args):
        import os
        env = dict(os.environ,PYTHONDONTWRITEBYTECODE="1",PYTHONUTF8="1")
        env.pop("NBF_LIVE",None)
        env.pop("NBF_JOB",None)
        interpreter=Path(sys.executable)
        if interpreter.name.lower()=="pythonw.exe":
            interpreter=interpreter.with_name("python.exe")
        ident = None
        # Never return command output, paths, provider diagnostics or credentials to clients.
        reason = "Evaluation stopped before a complete report was saved."
        with subprocess.Popen([str(interpreter),"-B","-u",str(ROOT/"bench.py"),*args],
             cwd=ROOT,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,
             encoding="utf-8",errors="replace",env=env,
             creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0)) as child:
            for line in child.stdout:
                m = re.match(r"^Running ("+RUN_ID+r") ",line)
                if m:
                    ident=m[1]
                    with self.lock:
                        self.current["id"]=ident
                if "Codex" in line or "catalog" in line:
                    reason="The exact account, model, effort or skill isolation check could not be verified. No substitute was used."
                if "Missing local Promptfoo" in line:
                    reason="This copy needs the local Promptfoo dependency and Node runtime."
                if "Promptfoo failed" in line:
                    reason="Promptfoo failed. Check the local runner log for this run."
                if "Snapshot changed" in line:
                    reason="The configuration changed during execution. No comparable result was saved."
            rc = child.wait()
        if ident:
            file=ROOT/"runs"/ident/"summary.json"
            if file.is_file():
                report=bench.read(file)
                exact(report["id"]==ident and report["split"]=="dev" and report["provider"]==self.current["provider"],
                      "Unexpected result identity.")
                if report["execution_errors"] or rc not in (0,1):
                    return {"state": "incomplete","message": "Incomplete delivery. Open the result to check missing responses or errors."}
                return {"state": "complete","message": "Ready for human review." if report["kind"]=="dialogue"
                            else f'{report["passed"]} of {report["total"]} checks passed.'}
        return {"state": "blocked","message": reason,"id": None}

