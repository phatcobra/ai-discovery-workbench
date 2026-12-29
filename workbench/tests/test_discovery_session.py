"""Discovery permission boundaries. Synthetic identities and loopback HTTP only."""
import http.client
import json
from pathlib import Path
import sys
import threading
import time
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import discovery_local
import phone
import phone_tail
import trusted_phone
import viewer


MODELS = "/api/discovery/models"
GENERATE = "/api/discovery/generate"
PAIR = "/api/tailscale/open"
DEVICE = "100.64.12.3"
HOST = "computer.example.ts.net"


class DiscoverySession(unittest.TestCase):
    def setUp(self):
        self.session = phone.Phone()
        self.server = viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI)
        threading.Thread(target=self.server.serve_forever, args=(0.01,), daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.replace(viewer, "phone", self.session)
        self.replace(viewer.studio_data, "state", Mock(side_effect=dict))
        self.models = self.replace(discovery_local, "models", Mock(return_value=["mock"]))
        self.propose = self.replace(discovery_local, "propose", Mock(return_value={"ideas":[]}))
        self.cookie = ""

    def replace(self, obj, field, value):
        p = patch.object(obj, field, value)
        self.addCleanup(p.stop)
        return p.start()

    def query(self, path, body=None, **headers):
        remote = getattr(self.server, "phone", False)
        host = self.server.authority if remote else "127.0.0.1:"+str(self.server.server_port)
        h = {"Host":host, "Cookie":self.cookie, "Content-Type":"application/json",
             "Origin":("https://" if remote else "http://")+host, "X-Workbench":"dashboard"}
        h.update(headers)
        c = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=5)
        try:
            c.request("GET" if body is None else "POST", path,
                      None if body is None else json.dumps(body), h)
            r = c.getresponse()
            return r.status, r.read()
        finally:
            c.close()

    def phone_pair(self, opted_in=True):
        # Same request handler, with headers representing the already established HTTPS layer.
        self.server.phone = True
        self.server.authority = HOST+":15502"
        self.server.peer = Mock()
        self.server.peer.matches.return_value = True
        self.server.discovery = opted_in
        self.server.trusted = True
        self.session.server = self.server
        self.session.expires = time.monotonic()+60
        self.cookie = self.session.pair_device(self.server, "127.0.0.1").split(";")[0]

    def test_desktop_generation_requires_local_origin_and_explicit_confirmation(self):
        self.assertTrue(json.loads(self.query("/api/state")[1])["discovery"])
        self.assertEqual(json.loads(self.query(MODELS)[1]), {"models":["mock"]})
        self.assertEqual(self.query(GENERATE, {"confirm":True}, Origin="https://other.invalid")[0],403)
        for value in ("true", 1, False, None):
            self.assertEqual(self.query(GENERATE, {"confirm":value})[0],400)
        self.propose.assert_not_called()
        self.assertEqual(self.query(GENERATE, {"confirm":True})[0],200)
        self.propose.assert_called_once()

    def test_only_pc_can_authorize_trusted_pair(self):
        with patch.object(self.session, "start", return_value={}) as start:
            for extra in ({"discovery":True}, {"approved_domain":None,"discovery":True},
                          {"approved_domain":HOST,"discovery":1}, {"approved_domain":HOST,"discovery":"true"},
                          {"approved_domain":HOST,"discovery":True,"live":True}):
                self.assertEqual(self.query(PAIR, {"device":DEVICE,**extra})[0],400)
            self.assertEqual(self.query("/api/phone/open",{"ip":DEVICE,"live":False,"discovery":True})[0],400)
            start.assert_not_called()
            self.assertEqual(self.query(PAIR, {"device":DEVICE,"approved_domain":HOST})[0],200)
            self.assertIs(start.call_args.kwargs["discovery"],False)
            self.assertEqual(self.query(PAIR, {"device":DEVICE,"approved_domain":HOST,"discovery":True})[0],200)
            start.assert_called_with(None,False,viewer.UI,device=DEVICE,approved_domain=HOST,discovery=True)

    def test_trusted_pair_is_bound_to_one_listener(self):
        for options in ({"device":DEVICE}, {"approved_domain":HOST}, {}, {"device":DEVICE,"approved_domain":HOST,"discovery":1}):
            with self.assertRaises(ValueError):
                self.session.start(None,False,viewer.UI,**{"discovery":True,**options})
        peer=Mock(ip=DEVICE,local_ip="100.64.12.4")
        with patch.object(phone_tail,"select",return_value=peer), \
             patch.object(phone,"qr_rows",return_value=[]),patch.object(phone,"PhoneServer",side_effect=lambda *_:Mock()), \
             patch.object(trusted_phone,"context",return_value=(object(),"test")) as cert, \
             patch.object(phone.threading.Thread,"start"):
            peer.matches.return_value=False
            with self.assertRaises(ValueError):
                self.session.start(None,False,viewer.UI,device=DEVICE,approved_domain=HOST,discovery=True)
            self.assertFalse(self.session.status()["active"])
            peer.matches.return_value=True
            for opt in (True,False):
                state=self.session.start(None,False,viewer.UI,device=DEVICE,approved_domain=HOST,
                                         **({"discovery":True} if opt else {}))
                cert.assert_called_with(HOST,peer)
                self.assertIs(state["discovery"],opt)
                self.assertFalse(state["allow_live"])
                self.session.close()

    def test_discovery_cannot_be_enabled_by_phone_or_old_session(self):
        self.phone_pair(False)
        self.assertFalse(json.loads(self.query("/api/state")[1])["discovery"])
        self.assertEqual(self.query(PAIR, {"device":DEVICE,"approved_domain":HOST,"discovery":True})[0],404)
        del self.server.discovery
        self.assertEqual(self.query(MODELS)[0],403)
        self.assertEqual(self.query(GENERATE, {"confirm":True,"discovery":True})[0],403)
        self.models.assert_not_called()
        self.propose.assert_not_called()

    def test_trusted_phone_discovery_leaves_live_evaluation_disabled(self):
        self.phone_pair()
        self.assertIn(b"Ollama",self.query("/", Cookie="")[1])
        state=json.loads(self.query("/api/state")[1])
        self.assertTrue(state["discovery"])
        self.assertFalse(state["live"])
        self.assertEqual(self.query(MODELS)[0],200)
        self.assertEqual(self.query(GENERATE, {"confirm":True})[0],200)
        self.assertEqual(self.query("/api/practice/models")[0],403)
        self.assertEqual(self.query("/api/practice", {})[0],403)
        with patch.object(viewer.runner, "start",return_value={}) as start:
            self.query("/api/run", {})
            start.assert_called_once_with({},False)

    def test_expired_missing_or_changed_identity_blocks_models_and_generation(self):
        self.phone_pair()
        self.assertEqual(self.query(GENERATE, {"confirm":True}, Cookie="")[0],403)
        self.server.trusted=False
        self.assertEqual(self.query(MODELS)[0],403)
        self.server.trusted=True
        self.server.peer.matches.return_value=False
        self.assertEqual(self.query(MODELS)[0],403)
        self.assertEqual(self.query(GENERATE, {"confirm":True})[0],403)
        self.server.peer.matches.return_value=True
        self.session.expires=0
        self.assertEqual(self.query(GENERATE, {"confirm":True})[0],403)
        self.models.assert_not_called()
        self.propose.assert_not_called()

    def test_permission_checked_inside_request_and_again_before_returning(self):
        self.phone_pair()
        checks=[]
        def revoke(body, permitted):
            checks.append(permitted())
            self.server.peer.matches.return_value=False
            checks.append(permitted())
            return {"ideas":["should not be returned"]}
        self.propose.side_effect=revoke
        code, response=self.query(GENERATE, {"confirm":True})
        self.assertEqual(checks,[True,False])
        self.assertEqual(code,403)
        self.assertNotIn(b"should not be returned",response)

    def test_provider_errors_do_not_echo_untrusted_content(self):
        self.propose.side_effect=ValueError("PRIVATE")
        status, body=self.query(GENERATE, {"confirm":True})
        self.assertEqual(status,409)
        self.assertNotIn(b"PRIVATE",body)
        self.propose.side_effect=discovery_local.DiscoveryError("Select an installed model.")
        self.assertIn(b"Select an installed model.",self.query(GENERATE, {"confirm":True})[1])
