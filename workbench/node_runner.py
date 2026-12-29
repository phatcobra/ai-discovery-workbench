"""Run trusted JavaScript checks with data on stdin and a bounded lifetime."""
import os
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SCRIPTS = {"facts_engine.cjs", "framing_audit.cjs", "probe-bridge.cjs",
           "third-bench.cjs", "third-guard.cjs"}


def node_executable():
    """Skip relative PATH entries, the working directory and the checkout."""
    filename = "node.exe" if os.name == "nt" else "node"
    for entry in os.get_exec_path():
        folder = Path(entry.strip('"'))
        if not folder.is_absolute():
            continue
        match = shutil.which(str(folder / filename))
        if match:
            binary = Path(match).resolve()
            if binary.parent != Path.cwd().resolve() and not binary.is_relative_to(ROOT.parent):
                return str(binary)
    raise FileNotFoundError("Install Node on an absolute PATH outside the checkout.")


def run_node(arguments, *, cwd, input=None, timeout=120, check=True, text=False,
             encoding=None, capture_output=False):
    """Accept only project scripts or source defined by the calling test.

    Never pass user content as JavaScript. The caller serializes fixture data
    into input. These local checks do not need provider keys or Node hooks.
    """
    if not isinstance(arguments, (list, tuple)) or not arguments:
        raise ValueError("Expected Node script arguments")
    if arguments[0] == "-e":
        if len(arguments) < 2 or not arguments[1].strip():
            raise ValueError("Expected a local test program")
        args = ["-e", arguments[1], "--", *arguments[2:]]
    elif arguments[0] in SCRIPTS and Path(cwd).resolve() == ROOT:
        args = [str(ROOT / arguments[0]), *arguments[1:]]
    else:
        raise ValueError("Unrecognized Node entry point")
    env = {k: os.environ[k] for k in (
        "SYSTEMROOT", "WINDIR", "TMP", "TEMP", "TMPDIR", "LANG", "LC_ALL", "TZ"
    ) if k in os.environ}
    return subprocess.run(
        [node_executable(), *args], cwd=cwd, env=env, input=input,
        stdout=subprocess.PIPE, stderr=subprocess.PIPE if capture_output else None,
        timeout=timeout, check=check, text=text, encoding=encoding,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )


def node_output(arguments, **kwargs):
    return run_node(arguments, **kwargs).stdout
