"""Run trusted JavaScript checks with data on stdin and a bounded lifetime."""
import asyncio
import os
import shutil
from contextlib import suppress
from dataclasses import dataclass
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


# Bound both output streams independently, even when a checker fails.
MAX_OUTPUT = 64 * 1024 * 1024
CREATE_NO_WINDOW = 0x08000000 if os.name == "nt" else 0


@dataclass(frozen=True)
class NodeResult:
    returncode: int
    stdout: bytes | str
    stderr: bytes | str | None


async def _read_limited(stream, limit):
    buf = bytearray()
    while chunk := await stream.read(65536):
        if len(buf) + len(chunk) > limit:
            raise ValueError("Local checker exceeded the output limit")
        buf.extend(chunk)
    return bytes(buf)


async def _send(writer, data):
    with suppress(BrokenPipeError, ConnectionResetError):
        if data:
            writer.write(data)
            await writer.drain()
        writer.close()
        await writer.wait_closed()


async def _execute(args, cwd, env, data, timeout):
    # Drain both pipes while sending the input. Checkers can emit output
    # before consuming a full batch, including during error handling.
    pipe = asyncio.subprocess.PIPE
    process = await asyncio.create_subprocess_exec(
        node_executable(), *args, cwd=cwd, env=env, stdin=pipe, stdout=pipe, stderr=pipe,
        creationflags=CREATE_NO_WINDOW,
    )
    workers = [
        asyncio.create_task(_send(process.stdin, data)),
        asyncio.create_task(_read_limited(process.stdout, MAX_OUTPUT)),
        asyncio.create_task(_read_limited(process.stderr, MAX_OUTPUT)),
    ]
    try:
        async with asyncio.timeout(timeout):
            _, out, err = await asyncio.gather(*workers)
            return await process.wait(), out, err
    finally:
        for task in workers:
            task.cancel()
        await asyncio.gather(*workers, return_exceptions=True)
        if process.returncode is None:
            with suppress(ProcessLookupError):
                process.kill()
        await process.communicate()


def run_node(arguments, *, cwd, stdin_data=None, timeout=120, check=True, text=False,
             encoding=None, capture_output=False):
    """Accept only project scripts or source defined by the calling test.

    Never pass user content as JavaScript. The caller serializes fixture data
    into stdin_data. These local checks do not need provider keys or Node hooks.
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
    codec = encoding or "utf-8"
    data = stdin_data.encode(codec) if isinstance(stdin_data, str) else stdin_data
    code, out, err = asyncio.run(_execute(args, cwd, env, data, timeout))
    if check and code:
        raise OSError(f"Local Node checker failed with exit code {code}")
    if text or encoding:
        out, err = out.decode(codec), err.decode(codec, errors="replace")
    return NodeResult(code, out, err if capture_output else None)


def node_output(arguments, **kwargs):
    return run_node(arguments, **kwargs).stdout
