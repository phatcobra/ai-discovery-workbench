"""Local dashboard, scoped development actions and optional paired phone session."""
import json,re,subprocess,sys,os,signal,time,socket,threading
from pathlib import Path
from urllib.parse import urlsplit
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from node_runner import node_executable
from phone import Phone,LOGIN
from studio_jobs import Runner
import studio_data
from scorers.behavior import unique

ROOT=Path(__file__).resolve().parent
HISTORY=ROOT/'runs'
ID=r'[0-9]{8}T[0-9]{6}Z-[0-9a-f]{6}'
runner=Runner()
phone=Phone()

def dashboard():
    html=(ROOT/'dashboard.html').read_text(encoding="utf8")
    html=html.replace("<!--studio-ui-->",(ROOT/'studio.html').read_text(encoding="utf8")).replace('id="oldView"','id="oldView" hidden')
    js="\n".join((ROOT/f).read_text(encoding="utf8") for f in ("test-editor.js","studio.js"))
    return html.replace("<!--studio-code-->","<script>"+js+"</script>").encode()

def fetch(target):
    if target=='/':return 'text/html',dashboard()
    if target=='/runs':
        rows=[]
        for p in sorted(HISTORY.glob('*/summary.json'),reverse=True):
            if re.fullmatch(ID,p.parent.name) and p.resolve().is_relative_to(HISTORY.resolve()):
                rows.append(json.loads(p.read_bytes()))
        return 'application/json',json.dumps(rows).encode()
    if re.fullmatch('/runs/'+ID,target):
        p=HISTORY/target.split('/')[-1]/'report.json'
        if p.resolve().is_relative_to(HISTORY.resolve()) and p.is_file() and (p.parent/'summary.json').exists():
            return 'application/json',p.read_bytes()
    raise FileNotFoundError()

class UI(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def setup(self):
        super().setup()
        self.connection.settimeout(12)
        self.remote=getattr(self.server,"phone",False)
    def valid(self,write=False):
        host=self.headers.get("Host","")
        if len(self.headers.get_all("Host",[]))!=1:return False
        valid_hosts=(self.server.authority,) if self.remote else tuple(
            h+":"+str(self.server.server_port) for h in ("localhost","127.0.0.1"))
        if host not in valid_hosts:return False
        expected=("https://" if self.remote else "http://")+host
        if self.headers.get("Origin",expected)!=expected:return False
        if write:
            return (self.headers.get("Origin")==expected and self.headers.get("X-Workbench")=="dashboard"
                    and self.headers.get_content_type()=="application/json"
                    and not self.headers.get("Transfer-Encoding") and len(self.headers.get_all("Content-Length",[]))==1)
        return self.headers.get("Sec-Fetch-Site")!="cross-site" or self.path=="/"
    def authorized(self):
        return not self.remote or phone.authorized(self.server,self.headers.get("Cookie"))
    def discovery_allowed(self):
        if not self.remote:return self.client_address[0]=="127.0.0.1"
        return phone.may_discover(self.server,self.headers.get("Cookie"),self.client_address[0])
    def discovery_request(self,body=None):
        if not self.discovery_allowed():return self.send_error(403)
        if body is not None and body.get("confirm") is not True:
            return self.json({"error":"Confirm each local idea request."},400)
        try:
            import discovery_local
        except ImportError:
            return self.json({"error":"This dashboard is missing the local idea generator."},409)
        try:
            if body is None:
                result={"models":discovery_local.models()}
            else:
                with runner.lock:runner.available()
                result=discovery_local.propose(body,self.discovery_allowed)
        except discovery_local.DiscoveryError as exc:
            return self.json({"error":str(exc)[:320]},409)
        except (ValueError,RuntimeError,TypeError,KeyError,OSError,RecursionError):
            return self.json({"error":"Local idea generation unavailable. Check the inputs and your installed Ollama model."},409)
        if not self.discovery_allowed():return self.send_error(403)
        return self.json(result)
    def json(self,value,code=200,cookie=None):
        self.reply('application/json',json.dumps(value,allow_nan=False).encode(),code,cookie)
    def reply(self,kind,body,code=200,cookie=None):
        self.send_response(code)
        if cookie:self.send_header("Set-Cookie",cookie)
        self.send_header("Content-Type",kind+"; charset=utf-8")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("Cross-Origin-Resource-Policy","same-origin")
        self.send_header("Content-Security-Policy","default-src 'none'; connect-src 'self'; frame-ancestors 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'")
        self.send_header("Cache-Control","no-store");self.send_header("Content-Length",str(len(body)))
        try:
            self.end_headers()
            self.wfile.write(body)
        except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
            # The tab may close during a status poll. A second reply cannot be delivered.
            self.close_connection=True
    def do_GET(self):
        if not self.valid():return self.send_error(403)
        path=urlsplit(self.path).path
        if not self.authorized():
            if path=="/" and getattr(self.server,"peer",None):
                import phone_tail
                page=phone_tail.LOGIN
                if getattr(self.server,"discovery",False) is True:
                    page=page.replace("Live runs are off.","You can request ideas from Ollama on the PC after confirming each request. Cloud and evaluation runs using AI are off.")
                return self.reply("text/html",page.encode())
            if path=="/":return self.reply("text/html",LOGIN.encode())
            return self.json({"error":"Pair this phone on the PC first."},403)
        try:
            if path.startswith("/api/"):
                if self.headers.get("X-Workbench")!="dashboard":return self.send_error(403)
                if path=="/api/state":
                    discovery=self.discovery_allowed()
                    with runner.lock:
                        state=studio_data.state()
                        settings=json.loads((ROOT/"settings.json").read_bytes())
                        state.update(remote=self.remote,practice=True,fixedPractice=True,discovery=discovery,live=not self.remote or phone.allow_live,
                                     model=settings["codex_model"],effort=settings["effort"],job=runner.status())
                        return self.json(state)
                if path=="/api/status":return self.json(runner.status())
                if path=="/api/discovery/models":return self.discovery_request()
                if path=="/api/practice/models":
                    if self.remote and not phone.allow_live:return self.send_error(403)
                    import ollama_local
                    return self.json({"models":ollama_local.available()})
                if path=="/api/phone" and not self.remote:return self.json(phone.status())
                if path=="/api/tailscale" and not self.remote:
                    import phone_tail
                    return self.json(phone_tail.candidates())
                if path=="/api/tailscale/hostname" and not self.remote:
                    import trusted_phone
                    return self.json({"hostname":trusted_phone.available_domain()})
                if path=="/api/addresses" and not self.remote:
                    import phone_tls
                    return self.json(phone_tls.addresses())
                return self.send_error(404)
            kind,body=fetch(path)
            self.reply(kind,body)
        except FileNotFoundError:self.send_error(404)
        except (ValueError,OSError,RuntimeError,KeyError,TypeError):
            self.json({"error":"Cannot read workspace. Check the test files and candidate."},409)

    def reject_write(self):
        # Closing with unread request bytes can reset the connection on Windows,
        # destroying the 403 before a local client receives it. Reject first,
        # then discard only a small, unambiguous body. Never parse or dispatch it.
        self.close_connection=True
        try:
            self.send_error(403)
            lengths=self.headers.get_all("Content-Length",[])
            if (len(lengths)!=1 or "Transfer-Encoding" in self.headers or
                    "Expect" in self.headers or not re.fullmatch("[0-9]{1,5}",lengths[0])):
                return
            remaining=int(lengths[0])
            if not 0<remaining<=8192:return
            end=time.monotonic()+0.2
            while remaining:
                wait=end-time.monotonic()
                if wait<=0:break
                self.connection.settimeout(wait)
                chunk=self.rfile.read1(remaining)
                if not chunk:break
                remaining-=len(chunk)
        except OSError:
            # Client closed or timed out after rejection.
            return
    def do_POST(self):
        if not self.valid(True):return self.reject_write()
        pair=self.remote and self.path=="/api/pair"
        if not pair and not self.authorized():return self.reject_write()
        try:
            size=int(self.headers.get("Content-Length","-1"))
            if not 0<size<=(256 if pair else 2**20):return self.send_error(413)
            body=json.loads(self.rfile.read(size),object_pairs_hook=unique,
                            parse_constant=lambda x: (_ for _ in ()).throw(ValueError("Invalid number.")))
            if type(body) is not dict:raise ValueError("Expected a JSON object.")
            if pair:
                if getattr(self.server,"peer",None):
                    cookie=phone.pair_device(self.server,self.client_address[0]) if body.get("device") is True else None
                else:
                    cookie=phone.pair(self.server,body.get("code"))
                if not cookie:return self.send_error(403)
                return self.json({"ok":True},cookie=cookie)
            if self.path=="/api/tailscale/open" and not self.remote:
                if (set(body) not in ({"device"},{"device","approved_domain"},{"device","approved_domain","discovery"})
                        or not isinstance(body["device"],str) or type(body.get("discovery",False)) is not bool):
                    return self.send_error(400)
                if "approved_domain" in body and (not isinstance(body["approved_domain"],str) or not body["approved_domain"]):
                    return self.send_error(400)
                return self.json(phone.start(None,False,UI,device=body["device"],
                                             approved_domain=body.get("approved_domain"),discovery=body.get("discovery",False)))
            if self.path=="/api/disconnect" and self.remote:
                with phone.guard:
                    if not self.authorized():return self.send_error(403)
                    phone.close()
                    return self.json({"ok":True})
            if self.path=="/api/phone/open" and not self.remote:
                if set(body)!={"ip","live"}:return self.send_error(400)
                return self.json(phone.start(body["ip"],body["live"],UI))
            if self.path=="/api/phone/close" and not self.remote:
                phone.close()
                return self.json(phone.status())
            if self.path=="/api/discovery/generate":return self.discovery_request(body)
            if self.path=="/api/practice":
                def permitted():
                    return self.authorized() and (not self.remote or phone.allow_live)
                if not permitted():return self.send_error(403)
                import probe_run
                with runner.lock:runner.available()
                return self.json(probe_run.action(body,permitted))
            with runner.lock:
                if not self.authorized():return self.send_error(403)
                if self.path=="/api/preview":
                    return self.json(studio_data.frames(body["kind"],body["case"]))
                if self.path=="/api/run":
                    return self.json(runner.start(body,not self.remote or phone.allow_live),202)
                runner.available()
                if self.path=="/api/test":
                    return self.json(studio_data.save_test(body["doc"],body["rev"]))
                if self.path=="/api/candidate":
                    return self.json(studio_data.save_candidate(body["text"],body["rev"]))
                return self.send_error(404)
        except (UnicodeError,TypeError,KeyError,AttributeError,RecursionError,json.JSONDecodeError):
            self.json({"error":"Invalid request. Check the fields and try again."},400)
        except ValueError as e:
            self.json({"error":str(e)[:320]},409)
        except (OSError,RuntimeError):
            self.json({"error":"Local operation unavailable. Check your workspace."},409)

def serve(env,cli):
    with ThreadingHTTPServer(('127.0.0.1',15503),UI) as http:
        cwd=ROOT/'.lab/browser'
        cwd.mkdir(exist_ok=True,parents=True)
        child=None
        with socket.socket() as sock:
            sock.settimeout(0.4)
            native=sock.connect_ex(('127.0.0.1',15500))==0
        if not native:
            child=subprocess.Popen(['node','--require',str(ROOT/'loopback.cjs'),str(cli),'view','-p','15500','-n'],
                                   executable=node_executable(),env=env,cwd=cwd,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        try:
            print('Dashboard http://127.0.0.1:15503/   Promptfoo http://127.0.0.1:15500/   Ctrl+C to stop.',flush=True)
            http.serve_forever()
        except KeyboardInterrupt:return 0
        finally:
            phone.close()
            if child and child.poll() is None:
                child.terminate()
                try:child.wait(5)
                except subprocess.TimeoutExpired:child.kill();child.wait()
