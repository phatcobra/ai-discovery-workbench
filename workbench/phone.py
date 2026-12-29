"""Optional short-lived paired HTTPS endpoint. The desktop is the only controller."""
import hmac
import json
import re
import secrets
import shutil
import subprocess
import threading
import time
from http.cookies import CookieError, SimpleCookie
from http.server import ThreadingHTTPServer
from pathlib import Path

PORT=15502
COOKIE="__Host-NBF"
PAIR_SECONDS=300
SESSION_SECONDS=3600


def qr_rows(url):
    """Use npm's bundled encoder when available. The QR carries only the local URL."""
    try:
        node=shutil.which("node")
        if not node:return []
        qr=Path(node).parent/"node_modules/npm/node_modules/qrcode-terminal/vendor/QRCode"
        if not (qr/"index.js").is_file():return []
        script="""const QR=require(process.argv[1]), code=new QR(-1,1);
          code.addData(process.argv[2]);code.make();
          console.log(JSON.stringify(code.modules.map(row=>row.map(v=>v?'1':'0').join(''))));"""
        result=subprocess.run([node,"-e",script,str(qr),url],capture_output=True,timeout=5,check=True,
                              creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        return json.loads(result.stdout)
    except (OSError,ValueError,subprocess.SubprocessError):
        return []


class PhoneServer(ThreadingHTTPServer):
    # Handshake happens on an individual request thread with a deadline.
    allow_reuse_address=False
    peer=None
    discovery=False
    def verify_request(self,request,client_address):
        return self.peer is None or client_address[0]==self.peer.ip
    def finish_request(self,request,client_address):
        request.settimeout(8)
        if self.peer:self.reached.add("Selected phone reached TCP")
        try:
            with self.context.wrap_socket(request,server_side=True) as session:
                if self.peer:self.reached.add("HTTPS established")
                super().finish_request(session,client_address)
        except OSError:
            if self.peer:self.reached.add("Connection interrupted")
            return


class Phone:
    def __init__(self):
        self.guard=threading.RLock()
        self.server=None
        self.expires=0
        self.secret=None
        self.code=None
        self.allow_live=False

    def active(self,server):
        return server is not None and self.server is server and self.expires>time.monotonic()

    def status(self):
        with self.guard:
            if not self.active(self.server):
                return {"active":False}
            peer=getattr(self.server,"peer",None)
            return {"active": True,"url": self.url,"qr": self.qr if not self.secret else [],
                        "device": peer.ip if peer else None,"trusted": bool(getattr(self.server,"trusted",False)),
                        "discovery": getattr(self.server,"discovery",False) is True,
                        "fingerprint": self.fingerprint,"paired": bool(self.secret),"code": self.code,
                        "seconds": max(0,int(self.expires-time.monotonic())),"allow_live": self.allow_live}

    def start(self,ip,live,handler,*,device=None,approved_domain=None,discovery=False):
        import phone_tls
        with self.guard:
            if self.active(self.server):
                raise ValueError("Disconnect the current phone session first.")
            peer=None
            if type(discovery) is not bool or (discovery and (not device or not approved_domain)):
                raise ValueError("Local idea generation requires a selected Tailscale phone with trusted HTTPS.")
            if approved_domain is not None and device is None:
                raise ValueError("Trusted phone HTTPS requires a selected Tailscale device.")
            if device is not None:
                import phone_tail
                if live is not False or ip is not None:
                    raise ValueError("Tailscale sessions are offline only.")
                peer=phone_tail.select(device)
                ip=peer.local_ip
            elif type(live) is not bool or not isinstance(ip,str) or ip not in phone_tls.addresses():
                raise ValueError("Select a private network address on this PC.")
            self.close()
            try:
                if approved_domain is not None:
                    import trusted_phone
                    context,fingerprint=trusted_phone.context(approved_domain,peer)
                    if not peer.matches(device):
                        raise ValueError("Phone identity changed during certificate provisioning.")
                else:
                    context,fingerprint=phone_tls.tail_context(peer) if peer else phone_tls.context(ip)
                authority=f"{approved_domain or ip}:{PORT}"
                url=f"https://{authority}/"
                qr=qr_rows(url)
                server=PhoneServer((ip,PORT),handler)
            except (ValueError,RuntimeError,OSError,subprocess.SubprocessError) as exc:
                raise ValueError("Unable to start private HTTPS. Check the network address, port and certificate helper.") from exc
            server.peer=peer
            server.trusted=approved_domain is not None
            server.discovery=discovery
            server.reached=set()
            server.context=context
            server.phone=True
            server.authority=authority
            server.timeout=0.4
            self.server=server
            self.url,self.qr,self.fingerprint=url,qr,fingerprint
            self.code=None if peer else f"{secrets.randbelow(10**10):010d}"
            self.tries=0
            self.allow_live=live
            self.expires=time.monotonic()+PAIR_SECONDS
            threading.Thread(target=self.loop,args=(server,),daemon=True).start()
            return self.status()

    def loop(self,server):
        try:
            while self.active(server):
                server.handle_request()
        except (ValueError,OSError):
            pass
        finally:
            with self.guard:
                if self.server is server:self.close()

    def close(self):
        with self.guard:
            prior=self.server
            self.server=None
            self.code=self.secret=None
            self.allow_live=False
            self.expires=0
            if prior:prior.server_close()

    def pair(self,server,value):
        with self.guard:
            if not self.active(server) or not self.code or self.secret:return None
            if isinstance(value,str) and re.fullmatch(r"[0-9]{10}",value) and hmac.compare_digest(value,self.code):
                return self._grant()
            self.tries+=1
            if self.tries>=5:self.close()
            return None

    def pair_device(self,server,source):
        with self.guard:
            peer=getattr(server,"peer",None)
            if not self.active(server) or self.secret or not peer or self.code is not None:return None
            if not peer.matches(source) or not self.active(server):return None
            return self._grant()

    def _grant(self):
        self.code=None
        self.secret=secrets.token_urlsafe(32)
        self.expires=time.monotonic()+SESSION_SECONDS
        return f"{COOKIE}={self.secret}; Path=/; Max-Age={SESSION_SECONDS}; HttpOnly; Secure; SameSite=Strict"

    def authorized(self,server,header):
        with self.guard:
            if not self.active(server) or not self.secret:return False
            try:
                cookies=SimpleCookie(header or "")
                return COOKIE in cookies and hmac.compare_digest(cookies[COOKIE].value,self.secret)
            except (ValueError,CookieError,TypeError):
                return False

    def may_discover(self,server,header,source):
        """Scope permission to the original device, authenticated session and trusted listener."""
        if (not self.authorized(server,header) or getattr(server,"discovery",False) is not True
                or getattr(server,"trusted",False) is not True or self.allow_live):
            return False
        peer=getattr(server,"peer",None)
        # Whois may take time. Leave the lock free to disconnect, then check the session again.
        return bool(peer and peer.matches(source) and self.authorized(server,header))

LOGIN="""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pair your phone · Evaluation workbench</title>
<style>body{margin:0;color:#163c36;background:#f4f7f4;font:16px/1.5 system-ui}
main{background:white;margin:10vh auto;padding:24px;width:min(83%,370px);border-radius:14px;border:1px solid #d1dad4}
h1{font:30px Georgia}input,button{display:block;padding:14px;border-radius:8px;font:inherit;width:100%;
box-sizing:border-box;margin:8px 0 16px;border:1px solid #adbcbb}button{background:#006653;color:white}
input{font-size:22px;letter-spacing:.1em}</style><main><small>EVALUATION WORKBENCH</small>
<h1>Connect this phone</h1><p>Use the code on your computer under Phone. Only continue if you started this connection and checked its certificate.</p>
<form><label>10-digit pairing code<input inputmode="numeric" autocomplete="off" pattern="[0-9]{10}" maxlength="10" required></label>
<button>Connect</button></form><p role="alert"></p></main><script>
document.querySelector('form').onsubmit=async e=>{
 e.preventDefault();const b=document.querySelector('button');b.disabled=true;
 try{const response=await fetch('/api/pair',{method:'POST',headers:{'Content-Type':'application/json','X-Workbench':'dashboard'},
 body:JSON.stringify({code:document.querySelector('input').value})});
 if(!response.ok)throw Error();location.replace('/')}
 catch{document.querySelector('[role=alert]').textContent='Code not accepted or session ended. Check Phone on the PC.';b.disabled=false}
}
</script></html>"""

