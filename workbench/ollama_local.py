"""Pinned Ollama profiles for the practice trials. No network access on import."""
import http.client
import json
import re

from scorers.behavior import decode


_NAMES = ("qwen3.5:4b", "gemma4:12b", "llama3.2:3b", "llama3.2:1b")
_LIMIT = 4 * 1024 * 1024


def _request(path, body=None):
    """Talk directly to loopback. No proxy, redirects, retries, or server error text."""
    if path not in ("/api/tags", "/api/version", "/api/show", "/api/chat"):
        raise ValueError("Unsupported local Ollama operation.")
    timeout = 600 if path == "/api/chat" else 10
    conn = http.client.HTTPConnection("127.0.0.1", 11434, timeout=timeout)
    try:
        if body is None:
            conn.request("GET", path)
        else:
            data = json.dumps(body, ensure_ascii=False, allow_nan=False).encode("utf-8")
            conn.request("POST", path, data, {"Content-Type": "application/json"})
        response = conn.getresponse()
        if response.status != 200:
            raise ValueError()
        raw = response.read(_LIMIT + 1)
        if len(raw) > _LIMIT:
            raise ValueError()
        result = decode(raw.decode("utf-8"))
        if "error" in result:
            raise ValueError()
        return result
    except TimeoutError:
        raise ValueError(f"Local Ollama timed out after {timeout} seconds. No retry. "
                         "Check available memory and GPU use before running again.") from None
    except (http.client.HTTPException, OSError, ValueError, RecursionError):
        raise ValueError("Local Ollama request failed. Check the service and installed model.") from None
    finally:
        conn.close()


def _tags():
    rows = _request("/api/tags").get("models")
    if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows):
        raise ValueError("Cannot read local Ollama models.")
    return rows


def _local(item):
    # A cloud-backed tag can appear in a local inventory.
    return not any(item.get(key) for key in ("remote_model", "remote_host", "remote", "cloud"))


def _identity(name, rows):
    matches = [row for row in rows if row.get("name") == name]
    if len(matches) != 1:
        return None
    row = matches[0]
    digest = row.get("digest")
    if (row.get("model", name) != name or not _local(row)
            or not isinstance(digest, str) or not re.fullmatch("[0-9a-f]{64}", digest)):
        return None
    info = _request("/api/show", {"model": name})
    caps = info.get("capabilities")
    if not _local(info) or not isinstance(caps, list) or "completion" not in caps:
        return None
    return {"model": name, "digest": digest, "think": False if "thinking" in caps else None}


def available():
    """Return the installed subset in stable order. Discovery never loads a model."""
    rows = _tags()
    return [name for name in _NAMES if _identity(name, rows)]


def profile(name):
    """Snapshot one exact model, server version and the paired generation settings."""
    if not isinstance(name, str) or name not in _NAMES:
        raise ValueError("Select one of the supported local Ollama models.")
    identity = _identity(name, _tags())
    if not identity:
        raise ValueError("Requested model is unavailable as a local Ollama chat model.")
    version = _request("/api/version").get("version")
    if not isinstance(version, str) or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError("Cannot verify the local Ollama version.")
    return {**identity, "version": version,
            "options": {"temperature": 0.3, "seed": 42, "num_ctx": 4096, "num_predict": 192}}


def reply(profile_snapshot, prompt, *, schema=None):
    """Send one independent user message. Keep blank and truncated outputs visible."""
    if not isinstance(profile_snapshot, dict) or not isinstance(prompt, str) or not prompt.strip():
        raise ValueError("Supply a local Ollama profile and a nonempty prompt.")
    current = profile(profile_snapshot.get("model"))
    if current != profile_snapshot or current["think"] is not profile_snapshot["think"]:
        raise ValueError("Local model or settings changed. The comparison stopped.")
    body = chat_body(current, prompt)
    if schema is not None:
        if not isinstance(schema, dict) or not schema:
            raise ValueError("Check the local response format before running.")
        body["format"] = schema
    return parse_reply(current, _request("/api/chat", body))


def chat_body(current, prompt):
    request = {
        "model": current["model"], "messages": [{"role": "user", "content": prompt}],
        "stream": False, "options": current["options"]
    }
    if current["think"] is not None:
        request["think"] = current["think"]
    return request


def parse_reply(current, data):
    message = data.get("message")
    counts = {k: data.get(k) for k in ("eval_count", "prompt_eval_count")}
    if (data.get("model") != current["model"] or data.get("done") is not True
            or data.get("done_reason") not in ("stop", "length")
            or not isinstance(message, dict) or message.get("role") != "assistant"
            or message.get("tool_calls") or not isinstance(message.get("content"), str)
            or any(n is not None and (type(n) is not int or n < 0) for n in counts.values())):
        raise ValueError("Unexpected Ollama reply. The comparison stopped.")
    return {"text": message["content"], "done_reason": data["done_reason"], **counts}
