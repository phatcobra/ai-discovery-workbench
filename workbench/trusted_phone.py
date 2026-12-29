"""Opt-in Tailscale certificate for the approved PC hostname. No public listener."""
import hashlib
import os
import re
import secrets
import ssl
import subprocess
import tempfile
import time
from pathlib import Path

import phone_tail
import phone_tls


def available_domain():
    """Read only. Display the exact DNS name before a desktop user approves issuance."""
    status=phone_tail.query("status","--json")
    me=status.get("Self")
    domains=status.get("CertDomains")
    if not isinstance(me,dict) or not isinstance(domains,list):return None
    name=me.get("DNSName")
    if not isinstance(name,str):return None
    name=name.rstrip(".")
    return name if name in domains and name.endswith(".ts.net") else None


def check_domain(domain,peer):
    label=r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"
    if not isinstance(domain,str) or not re.fullmatch(label+r"\."+label+r"\.ts\.net",domain):
        raise ValueError("Expected this computer's exact Tailscale HTTPS name.")
    status=phone_tail.query("status","--json")
    me=status.get("Self") or {}
    if (not isinstance(me,dict) or status.get("BackendState")!="Running" or me.get("Online") is not True
            or me.get("Expired") or me.get("UserID")!=peer.user
            or me.get("DNSName") not in (domain,domain+".")
            or not phone_tail.addr(peer.local_ip)
            or not isinstance(me.get("TailscaleIPs"),list) or peer.local_ip not in me["TailscaleIPs"]
            or not isinstance(status.get("CertDomains"),list) or domain not in status["CertDomains"]):
        raise ValueError("The approved hostname, owner or PC address no longer matches Tailscale.")
    return domain


def _issue(domain):
    """The CLI handles ACME. No raw key in argv, logs or the project."""
    exe=Path(os.environ.get("ProgramFiles",r"C:\Program Files"))/"Tailscale"/"tailscale.exe"
    openssl=phone_tls._openssl()
    flags=getattr(subprocess,"CREATE_NO_WINDOW",0)
    with tempfile.TemporaryDirectory(prefix="nbf-https-") as folder:
        cert=Path(folder)/"chain.pem"
        encrypted=Path(folder)/"temporary.pem"
        fetch=subprocess.run([str(exe),"cert","--cert-file="+str(cert),"--key-file=-",domain],
                             stdin=subprocess.DEVNULL,capture_output=True,cwd=folder,timeout=120,creationflags=flags, check=False)
        if fetch.returncode!=0 or not cert.is_file() or b"PRIVATE KEY-----" not in fetch.stdout:
            raise RuntimeError("Tailscale could not provide the requested certificate and key.")
        password=secrets.token_urlsafe(40)
        pack=subprocess.run([openssl,"pkey","-aes-256-cbc","-passout","env:NBF_ONCE_PASS","-out",str(encrypted)],
                            input=fetch.stdout,capture_output=True,timeout=12,cwd=folder,
                            env=dict(os.environ,NBF_ONCE_PASS=password),creationflags=flags, check=False)
        if pack.returncode or not encrypted.read_bytes().startswith(b"-----BEGIN ENCRYPTED PRIVATE KEY-----"):
            raise RuntimeError("Unable to protect temporary key material.")
        server=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        server.minimum_version=ssl.TLSVersion.TLSv1_2
        server.load_cert_chain(cert,encrypted,password=password)
        return server


def verify(server,domain):
    """Check the actual server context using a normal trusting client before binding."""
    client=ssl.create_default_context()
    ci,co,si,so=(ssl.MemoryBIO() for _ in range(4))
    browser=client.wrap_bio(ci,co,server_hostname=domain)
    service=server.wrap_bio(si,so,server_side=True)
    for _ in range(32):
        done=True
        for side,out,other in ((browser,co,si),(service,so,ci)):
            try:
                side.do_handshake()
            except ssl.SSLWantReadError:
                done=False
            if out.pending:
                other.write(out.read())
        if done:
            info=browser.getpeercert()
            if (("DNS",domain) not in info.get("subjectAltName",())
                    or ssl.cert_time_to_seconds(info["notAfter"]) < time.time()+4500):
                raise RuntimeError("Certificate name or validity check failed.")
            return hashlib.sha256(browser.getpeercert(binary_form=True)).hexdigest().upper(),info["notAfter"]
    raise RuntimeError("Certificate handshake incomplete.")


def context(domain,peer):
    check_domain(domain,peer)
    server=_issue(domain)
    fp,_=verify(server,domain)
    return server,":".join(fp[i:i+2] for i in range(0,64,2))

