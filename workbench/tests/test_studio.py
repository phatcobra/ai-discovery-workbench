"""Loopback-only service and job controls. No provider calls or real phone listener."""
import hashlib
import http.client
import json
import ssl
import sys
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import phone
import phone_tls
import studio_jobs as jobs
import viewer


class LocalServer(unittest.TestCase):
    def setUp(self):
        self.server=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
        threading.Thread(target=self.server.serve_forever,kwargs={"poll_interval":0.02},daemon=True).start()
        self.port=self.server.server_port
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def post(self,path,**headers):
        h={"Origin":f"http://127.0.0.1:{self.port}","Content-Type":"application/json","X-Workbench":"dashboard"}
        h.update(headers)
        c=http.client.HTTPConnection("127.0.0.1",self.port,timeout=5)
        c.request("POST",path,"{}",headers=h)
        r=c.getresponse()
        r.read();c.close()
        return r.status

    def test_local_requests(self):
        with patch.object(viewer.runner,"start",return_value={"state":"running"}) as start:
            for headers in [{"Origin":"https://other.invalid"},{"Origin":"null"},{"Host":"evil.invalid"},
                            {"X-Workbench":"other"},{"Content-Type":"text/plain"}]:
                self.assertEqual(self.post("/api/run",**headers),403)
            start.assert_not_called()
            self.assertEqual(self.post("/api/run"),202)
            start.assert_called_once_with({},True)
            for path in ("/api/holdout","/api/release","/api/freeze","/api/delete","/api/shell"):
                self.assertEqual(self.post(path),404)

    def test_dashboard_is_assembled(self):
        body=viewer.dashboard()
        for part in (b"navCandidate",b"testEditor",b"testNewClaim",b"testNewDialogue",b"/api/run",b"phoneOpen"):
            self.assertIn(part,body)
        self.assertNotIn(b"<!--studio",body)


class Paired(unittest.TestCase):
    def test_tail_session_source_and_identity(self):
        from unittest.mock import Mock
        peer=Mock(ip="100.64.12.34")
        server=Mock(peer=peer)
        self.assertTrue(phone.PhoneServer.verify_request(server,None,(peer.ip,1001)))
        self.assertFalse(phone.PhoneServer.verify_request(server,None,("100.64.12.35",1002)))
        session=phone.Phone()
        session.server=server
        session.expires=float("inf")
        self.assertIsNone(session.pair(server,"0000000000"))
        peer.matches.return_value=False
        self.assertIsNone(session.pair_device(server,peer.ip))
        peer.matches.return_value=True
        cookie=session.pair_device(server,peer.ip)
        self.assertTrue(session.authorized(server,cookie.split(";")[0]))
        self.assertIsNone(session.pair_device(server,peer.ip))
        self.assertFalse(session.allow_live)
        with self.assertRaises(ValueError):phone.Phone().start(None,True,viewer.UI,device=peer.ip)

    def test_temporary_session(self):
        try:phone_tls._openssl()
        except RuntimeError:self.skipTest("Optional HTTPS unavailable")
        ip="192.168.33.5"
        session=phone.Phone()
        factory=phone.PhoneServer
        with patch.object(phone_tls,"addresses",return_value=[ip]),patch.object(phone,"qr_rows",return_value=[]), \
             patch.object(phone,"PhoneServer",side_effect=lambda a,h:factory(("127.0.0.1",0),h)), \
             patch.object(viewer,"phone",session):
            self.addCleanup(session.close)
            with self.assertRaises(ValueError): session.start("0.0.0.0",False,viewer.UI)
            with self.assertRaises(ValueError): session.start("::",False,viewer.UI)
            p=session.start(ip,False,viewer.UI)
            host=session.server.authority
            ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
            # Pin the generated certificate itself in this loopback-only test.
            ctx.check_hostname=False
            ctx.verify_mode=ssl.CERT_NONE
            def query(path,body=None,cookie=""):
                c=http.client.HTTPSConnection("127.0.0.1",session.server.server_port,timeout=5,context=ctx)
                c.connect()
                observed=hashlib.sha256(c.sock.getpeercert(True)).hexdigest().upper()
                self.assertEqual(observed,p["fingerprint"].replace(":",""))
                c.request("GET" if body is None else "POST",path,None if body is None else json.dumps(body),
                           headers={"Host":host,"Cookie":cookie,"Origin":"https://"+host,
                                    "Content-Type":"application/json","X-Workbench":"dashboard"})
                r=c.getresponse()
                result=(r.status,r.read(),r.getheader("Set-Cookie"))
                c.close()
                return result
            self.assertIn(b"10-digit",query("/")[1])
            self.assertEqual(query("/runs")[0],403)
            self.assertEqual(query("/api/state")[0],403)
            self.assertEqual(query("/api/pair",{"code":"x"})[0],403)
            ok,_,cookie=query("/api/pair",{"code":p["code"]})
            self.assertEqual(ok,200)
            self.assertIn("HttpOnly; Secure; SameSite=Strict",cookie)
            cookie=cookie.split(";")[0]
            self.assertIsNone(session.status()["code"])
            self.assertEqual(query("/api/pair",{"code":p["code"]})[0],403)
            self.assertEqual(query("/api/phone",cookie=cookie)[0],404)
            self.assertEqual(query("/api/phone/open",{},cookie)[0],404)
            self.assertEqual(query("/api/phone/close",{},cookie)[0],404)
            self.assertIn(b"navTests",query("/",cookie=cookie)[1])
            with patch.object(viewer.studio_data,"state",return_value={}):
                state=json.loads(query("/api/state",cookie=cookie)[1])
                self.assertTrue(state["remote"])
                self.assertFalse(state["live"])
            with patch.object(viewer.runner,"start",return_value={}) as attempt:
                query("/api/run",{},cookie)
                attempt.assert_called_once_with({},False)
            previous=session.server
            session.close()
            self.assertFalse(session.authorized(previous,cookie))
            self.assertFalse(session.status()["active"])

    def test_rate_limit_and_expiry(self):
        from unittest.mock import Mock
        s=phone.Phone()
        s.server=instance=Mock()
        s.code="1234567890"
        s.tries=0
        s.expires=float("inf")
        for _ in range(5):self.assertIsNone(s.pair(instance,"1"))
        self.assertFalse(s.status()["active"])
        self.assertIsNone(s.pair(instance,"1234567890"))
        s.expires=0;s.server=instance
        self.assertFalse(s.active(instance))


class Plans(unittest.TestCase):
    def setUp(self):
        fake={"library":[{"case":{"id":"Demo"},"kind":"claim"},{"case":{"id":"Open"},"kind":"dialogue"}],
              "personal":[{"doc":{"case":{"id":"Mine"},"kind":"claim"},"rev":"2"}],
              "candidate":{"rev":"1"}}
        p=patch.object(jobs.studio_data,"state",return_value=fake)
        p.start();self.addCleanup(p.stop)
        self.plan={"kind": "claim","ids": ["Demo"],"candidate": "1","provider": "mock","repeat": 1,"revisions": {}}

    def test_plans(self):
        args,details=jobs.make_plan(self.plan)
        self.assertEqual(details["turns"],0)
        self.assertNotIn("--live",args)
        args,_=jobs.make_plan(dict(self.plan,provider="replay",ids=["Mine"],revisions={"Mine":"2"}))
        self.assertIn("replay",args)
        self.assertEqual(jobs.make_plan(dict(self.plan,kind="rules",provider="local",ids=[]))[0],["rules"])
        for edit in [{"kind": "release"},{"provider": "replay"},{"candidate": "9"},
                     {"ids": ["--live"]},{"ids": ["Open"]},{"ids": ["Mine"]},{"repeat": True},
                     {"provider": "codex"},{"repeat": 0},{"repeat": 6},{"ids": ["Demo","Demo"]},
                     {"model": "substitute"},{"holdout": True}]:
            with self.assertRaises(ValueError):jobs.make_plan(dict(self.plan,**edit))

    def test_live_requires_permission_one_case_one_repeat_and_explicit_confirmation(self):
        live=dict(self.plan,provider="codex")
        for edit in [{"repeat": 2},{"ids": ["Demo","Open"]}]:
            with self.assertRaises(ValueError):jobs.make_plan(dict(live,**edit),True)
        with patch.object(jobs.subprocess,"Popen") as provider,patch.object(jobs.threading.Thread,"start") as launch:
            _args,s=jobs.make_plan(live,True)
            self.assertEqual(s["turns"],12)
            runner=jobs.Runner()
            for value in (None,True,"yes","substitute/low/12/Demo"):
                with self.assertRaises(ValueError):runner.start({"plan":live,"confirm":value},True)
            valid=f'{s["model"]}/{s["effort"]}/12/Demo'
            with self.assertRaises(ValueError):runner.start({"plan":live,"confirm":valid},False)
            self.assertEqual(jobs.make_plan(dict(live,kind="dialogue",ids=["Open"]),True)[1]["turns"],15)
            provider.assert_not_called()
            launch.assert_not_called()

    def test_one_job(self):
        runner=jobs.Runner()
        with patch.object(jobs.threading.Thread,"start"):
            runner.start({"plan":self.plan,"confirm":None})
            with self.assertRaises(ValueError):runner.start({"plan":self.plan,"confirm":None})
            with self.assertRaises(ValueError):runner.available()

