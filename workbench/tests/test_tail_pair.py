"""Synthetic Tailscale records only. No command, network or listener is needed."""
import importlib.util
import sys
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
spec = importlib.util.spec_from_file_location("_tail_pair_fixture", Path(__file__).resolve().parents[1] / "phone_tail.py")
tail = importlib.util.module_from_spec(spec)
with patch.dict(sys.modules, {spec.name: tail}):
    spec.loader.exec_module(tail)

LOCAL, PHONE, OTHER = "100.64.1.1", "100.64.1.2", "100.64.1.3"


class TailPair(unittest.TestCase):
    def setUp(self):
        self.mobile = {"ID": "abc", "OS": "iOS", "UserID": 123, "Online": True, "TailscaleIPs": [PHONE]}
        self.status = {
            "BackendState": "Running",
            "Self": {"UserID": 123, "Online": True, "TailscaleIPs": [LOCAL]},
            "Peer": {"first": self.mobile},
        }
        self.who = {
            "Node": {"User": 123, "StableID": "abc", "Addresses": [PHONE + "/32"]},
            "UserProfile": {"ID": 123},
        }
        mock = patch.object(tail, "query", side_effect=self.query)
        self.queries = mock.start()
        self.addCleanup(mock.stop)

    def query(self, *args):
        if args == ("status", "--json"):
            return deepcopy(self.status)
        if args == ("whois", "--json", PHONE):
            return deepcopy(self.who)
        if args == ("whois", "--json", OTHER):
            return {"Node": {"User": 123, "StableID": "def", "Addresses": [OTHER + "/32"]},
                    "UserProfile": {"ID": 123}}
        self.fail(f"Unexpected query {args!r}")

    def test_candidates_include_both_mobile_platforms_only(self):
        self.status["Peer"]["second"] = dict(self.mobile, ID="def", OS="android", TailscaleIPs=[OTHER])
        self.assertCountEqual(tail.candidates(), [{"ip": PHONE, "os": "iOS"}, {"ip": OTHER, "os": "android"}])

    def test_ineligible_peers_neither_listed_nor_selectable(self):
        for change in ({"UserID": 456}, {"Online": False}, {"Expired": True},
                       {"Tags": ["tag:test"]}, {"ID": ""}, {"TailscaleIPs": [LOCAL]},
                       {"OS": "windows"}, {"TailscaleIPs": []}, {"TailscaleIPs": ["127.0.0.1"]}):
            with self.subTest(change=change):
                self.status["Peer"]["first"] = dict(self.mobile, **change)
                self.assertEqual(tail.candidates(), [])
                with self.assertRaises(ValueError):
                    tail.select(PHONE)

    def test_local_device_must_be_ready(self):
        for change in ({"BackendState": "Stopped"}, {"Self": {}},
                       {"Self": dict(self.status["Self"], Online=False)},
                       {"Self": dict(self.status["Self"], Expired=True)},
                       {"Self": dict(self.status["Self"], TailscaleIPs=[])}):
            with self.subTest(change=change), patch.dict(self.status, change):
                self.assertEqual(tail.candidates(), [])
                with self.assertRaises(ValueError):
                    tail.select(PHONE)

    def test_unlisted_phone_is_not_selectable(self):
        with self.assertRaises(ValueError):
            tail.select(OTHER)

    def test_duplicate_address_rejected(self):
        self.status["Peer"]["second"] = dict(self.mobile, ID="def")
        with self.assertRaises(ValueError):
            tail.select(PHONE)

    def test_immutable_selected_identity(self):
        selected = tail.select(PHONE)
        self.assertEqual((selected.local_ip, selected.ip, str(selected.user), selected.node),
                         (LOCAL, PHONE, "123", "abc"))
        with self.assertRaises(AttributeError):
            selected.ip = OTHER
        self.assertIs(selected.matches(PHONE), True)
        self.assertIs(selected.matches(OTHER), False)

    def test_selection_and_each_request_check_live_identity(self):
        for field, changes in (("Node", {"StableID": "replaced"}), ("Node", {"User": 456}),
                               ("Node", {"Tags": ["tag:test"]}), ("Node", {"Expired": True}),
                               ("UserProfile", {"ID": 456}), ("Node", {"Addresses": [OTHER + "/32"]}),
                               ("Node", {"Addresses": [PHONE + "/24"]})):
            with self.subTest(field=field, changes=changes):
                selected = tail.select(PHONE)
                self.assertIs(selected.matches(PHONE), True)
                with patch.dict(self.who[field], changes):
                    self.queries.reset_mock()
                    self.assertIs(selected.matches(PHONE), False)
                    self.queries.assert_any_call("whois", "--json", PHONE)
                    with self.assertRaises(ValueError):
                        tail.select(PHONE)

    def test_missing_whois_data_fails_closed(self):
        selected = tail.select(PHONE)
        self.who = {}
        self.assertIs(selected.matches(PHONE), False)
        with self.assertRaises(ValueError):
            tail.select(PHONE)


class QueryBoundary(unittest.TestCase):
    def test_unexpected_subcommands_never_start_a_tool(self):
        with patch.object(tail, "run_tool") as launch:
            for args in ((), ("status",), ("up", "--json"), ("status", "--json", "extra"),
                         ("whois", "--json", "--help"), ("whois", "--json", "127.0.0.1")):
                with self.subTest(args=args):
                    self.assertEqual(tail.query(*args), {})
            launch.assert_not_called()

    def test_status_and_peer_lookup_use_the_installed_binary(self):
        with patch.object(Path, "is_file", return_value=True), patch.object(tail, "run_tool") as launch:
            launch.return_value.stdout = b'{"ok":true}'
            for args in (("status", "--json"), ("whois", "--json", PHONE)):
                self.assertEqual(tail.query(*args), {"ok": True})
                program, *options = launch.call_args.args[0]
                self.assertEqual(Path(program).name, "tailscale.exe")
                self.assertEqual(options, list(args))
                self.assertEqual(launch.call_args.kwargs["cwd"], Path(program).parent)
                self.assertGreater(launch.call_args.kwargs["timeout"], 0)
                self.assertGreater(launch.call_args.kwargs["limit"], 0)
