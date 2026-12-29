"""Short, fixed local tools with bounded output and no inherited input.

Only trusted code supplies the program and options. Each caller validates
its data and selects the executable. This module owns transport and limits.
"""
import asyncio
import math
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from contextlib import suppress
from dataclasses import dataclass, field
from pathlib import Path

# Bound both output streams independently, even when a checker fails.
MAX_OUTPUT = 64 * 1024 * 1024
CREATE_NO_WINDOW = 0x08000000 if os.name == "nt" else 0


@dataclass(frozen=True)
class ToolResult:
    returncode: int
    stdout: bytes | str = field(repr=False)
    stderr: bytes | str | None = field(repr=False)


async def _read_limited(stream, limit, log=None):
    if stream is None:
        return b""
    buf = bytearray()
    size = 0
    while chunk := await stream.read(65536):
        size += len(chunk)
        if size > limit:
            raise ValueError("Local checker exceeded the output limit")
        if log is None:
            buf.extend(chunk)
        else:
            log.write(chunk)
            log.flush()
    return bytes(buf)


async def _send(writer, data):
    if writer is None:
        return
    with suppress(BrokenPipeError, ConnectionResetError):
        if data:
            writer.write(data)
            await writer.drain()
        writer.close()
        await writer.wait_closed()


async def _execute(command, cwd, env, data, timeout, limit, log):
    # Drain both pipes while sending the input. Checkers can emit output
    # before consuming a full batch, including during error handling.
    pipe = asyncio.subprocess.PIPE
    process = await asyncio.create_subprocess_exec(
        *command, cwd=cwd, env=env, stdin=pipe if data is not None else asyncio.subprocess.DEVNULL, stdout=pipe,
        stderr=pipe if log is None else asyncio.subprocess.STDOUT,
        creationflags=CREATE_NO_WINDOW,
    )
    workers = [
        asyncio.create_task(_send(process.stdin, data)),
        asyncio.create_task(_read_limited(process.stdout, limit, log)),
        asyncio.create_task(_read_limited(process.stderr, limit)),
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


def local_environment():
    """Keep OS locations, locale and scratch directories, but no provider secrets."""
    return {k: os.environ[k] for k in (
        "SYSTEMROOT", "WINDIR", "TMP", "TEMP", "TMPDIR", "LANG", "LC_ALL", "TZ",
        "PROGRAMDATA", "PROGRAMFILES", "SYSTEMDRIVE",
    ) if k in os.environ}


def _validate(command, timeout, limit):
    if not isinstance(command, (list, tuple)) or not command:
        raise ValueError("Missing tool command")
    program = Path(command[0])
    if not program.is_absolute() or not program.is_file():
        raise FileNotFoundError("Local tools require an absolute executable path")
    if program != Path(sys.executable):
        suffix = ".exe" if os.name == "nt" else ""
        allowed = {"node", "openssl", "tailscale", "powershell"}
        if program.name.lower() not in {name + suffix for name in allowed}:
            raise ValueError("Unknown local tool")
        if program.resolve().is_relative_to(Path(__file__).resolve().parents[1]):
            raise ValueError("External tool inside the checkout")
    if not math.isfinite(timeout) or timeout <= 0 or not 0 < limit <= MAX_OUTPUT:
        raise ValueError("Invalid tool budget")


def run_tool(command, *, cwd, timeout, stdin_data=None, limit=MAX_OUTPUT, env=None, check=True, log=None):
    """No shell. No stdin unless an explicit byte payload is supplied.

    Hosts with an active event loop run this synchronous operation on a
    separate thread. Never include arguments or tool output in exceptions.
    A caller-owned binary log receives merged output in arrival order.
    Logged bytes count against the same ceiling and are not kept in RAM.
    """
    _validate(command, timeout, limit)
    if stdin_data is not None and not isinstance(stdin_data, bytes):
        raise TypeError("Input must be bytes")
    child_env = local_environment() if env is None else env

    def call():
        return asyncio.run(_execute(command, cwd, child_env, stdin_data, timeout, limit, log))

    try:
        asyncio.get_running_loop()
    except RuntimeError:
        code, out, err = call()
    else:
        with ThreadPoolExecutor(max_workers=1) as worker:
            code, out, err = worker.submit(call).result()
    if check and code:
        raise OSError(f"Local tool failed with exit code {code}")
    return ToolResult(code, out, err)
