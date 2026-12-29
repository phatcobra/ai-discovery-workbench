"""Optional LAN HTTPS helpers. Does not bind sockets or modify any trust store."""
import hashlib
import ipaddress
import os
from pathlib import Path
import secrets
import shutil
import ssl
import subprocess
import tempfile


_PRIVATE = tuple(ipaddress.IPv4Network(net) for net in
                 ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))
_ENUMERATE = r"""
$ErrorActionPreference = 'Stop'
foreach ($nic in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
    if ($nic.OperationalStatus -ne 'Up' -or $nic.NetworkInterfaceType -eq 'Loopback') { continue }
    if ($nic.Name -like 'vEthernet (WSL*' -or $nic.Name -eq 'vEthernet (Default Switch)') { continue }
    foreach ($entry in $nic.GetIPProperties().UnicastAddresses) {
        if ($entry.Address.AddressFamily -eq 'InterNetwork' -and
            $entry.DuplicateAddressDetectionState -in 'Preferred', 'Deprecated') {
            $entry.Address.IPAddressToString
        }
    }
}
"""


def _private(ip):
    if not isinstance(ip, str):
        return False
    try:
        value = ipaddress.IPv4Address(ip)
    except ipaddress.AddressValueError:
        return False
    return str(value) == ip and any(value in network for network in _PRIVATE)


def _execute(command, *, stdin=b"", cwd=None):
    return subprocess.run(
        command, input=stdin, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
        check=True, timeout=20, shell=False, cwd=cwd,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    ).stdout


def _local_unicast():
    if os.name != "nt":
        return []
    ps = Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32/WindowsPowerShell/v1.0/powershell.exe"
    data = _execute([str(ps), "-NoProfile", "-NonInteractive", "-Command", _ENUMERATE])
    return data.decode("ascii").splitlines()


def addresses() -> list[str]:
    """Query active local interfaces only. No DNS lookup or outbound network probe."""
    try:
        return sorted({ip for ip in _local_unicast() if _private(ip)}, key=ipaddress.IPv4Address)
    except (OSError, subprocess.SubprocessError, UnicodeError):
        return []


def _openssl():
    if os.name == "nt":
        git = Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "Git"
        for relative in ("mingw64/bin/openssl.exe", "usr/bin/openssl.exe"):
            if (git / relative).is_file():
                return str(git / relative)
    path = shutil.which("openssl.exe" if os.name == "nt" else "openssl")
    if not path:
        raise RuntimeError("Phone HTTPS is unavailable. OpenSSL was not found.")
    return str(Path(path).resolve())


def context(ip: str) -> tuple[ssl.SSLContext, str]:
    """Generate a new 24-hour leaf certificate. The listener checks local address membership."""
    if not _private(ip):
        raise RuntimeError("Phone HTTPS requires a single private RFC 1918 IPv4 address.")
    return _leaf(ip)


def tail_context(peer):
    import phone_tail
    if not isinstance(peer,phone_tail.Peer) or not phone_tail.addr(peer.local_ip):
        raise RuntimeError("Expected a verified Tailscale interface.")
    return _leaf(peer.local_ip)


def _leaf(ip):
    executable = _openssl()
    try:
        server = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        server.minimum_version = ssl.TLSVersion.TLSv1_2
        password = secrets.token_urlsafe(32).encode("ascii")
        with tempfile.TemporaryDirectory(prefix="nbf-phone-") as folder:
            scratch = Path(folder)
            cert = scratch / "server.pem"
            key = scratch / "encrypted.pem"
            # Use a dedicated config so machine defaults cannot add alternate identities.
            (scratch / "request.cnf").write_text(
                "[req]\nprompt=no\ndistinguished_name=dn\nx509_extensions=leaf\n"
                f"[dn]\nCN={ip}\n[leaf]\nsubjectAltName=IP:{ip}\n"
                "basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\n"
                "extendedKeyUsage=serverAuth\n", encoding="ascii")
            _execute([
                executable, "req", "-x509", "-newkey", "ec",
                "-pkeyopt", "ec_paramgen_curve:prime256v1", "-sha256", "-days", "1",
                "-config", "request.cnf", "-out", cert.name, "-keyout", key.name,
                "-passout", "stdin", "-batch",
            ], stdin=password + b"\n", cwd=scratch)
            if not key.read_bytes().startswith(b"-----BEGIN ENCRYPTED PRIVATE KEY-----"):
                raise RuntimeError("Phone HTTPS could not protect temporary key material.")
            server.load_cert_chain(cert, key, password=password)
            der = ssl.PEM_cert_to_DER_cert(cert.read_text("ascii"))
            fingerprint = hashlib.sha256(der).digest().hex(":").upper()
        return server, fingerprint
    except (OSError, subprocess.SubprocessError, ValueError, AttributeError, NotImplementedError):
        raise RuntimeError("Phone HTTPS is unavailable. Certificate generation failed.") from None
