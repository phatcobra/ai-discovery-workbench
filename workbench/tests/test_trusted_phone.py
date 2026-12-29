"""Local certificate authorization tests. No live device lookup or certificate request."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch


with patch.object(sys, "path", [str(Path(__file__).resolve().parents[1]), *sys.path]):
    import phone_tail
    import trusted_phone


DOMAIN = "desktop.example.ts.net"
PEER = phone_tail.Peer("100.64.1.1", "100.64.1.2", 123, "abc")


class TrustedPhone(unittest.TestCase):
    def setUp(self):
        self.device = {"DNSName": DOMAIN + ".", "Online": True, "UserID": 123, "TailscaleIPs": [PEER.local_ip]}
        self.status = {"BackendState": "Running", "Self": self.device, "CertDomains": [DOMAIN]}
        self.query = self.enterContext(patch.object(phone_tail, "query", return_value=self.status))
        self.issue = self.enterContext(patch.object(trusted_phone, "_issue", side_effect=AssertionError("unexpected issuance")))
        self.verify = self.enterContext(patch.object(trusted_phone, "verify", return_value=("FA" * 32, "future")))

    def reject(self, domain):
        with self.assertRaises(ValueError):
            trusted_phone.check_domain(domain, PEER)
        with self.assertRaises(ValueError):
            trusted_phone.context(domain, PEER)
        self.issue.assert_not_called()
        self.verify.assert_not_called()

    def test_local_name_is_authorized(self):
        self.assertEqual(trusted_phone.check_domain(DOMAIN, PEER), DOMAIN)
        self.query.assert_called_once_with("status", "--json")
        self.issue.assert_not_called()

    def test_preview_does_not_request_certificate(self):
        self.assertEqual(trusted_phone.available_domain(),DOMAIN)
        with patch.dict(self.status,{"CertDomains":[]}):
            self.assertIsNone(trusted_phone.available_domain())
        self.issue.assert_not_called()

    def test_no_substring_matches(self):
        with patch.dict(self.status,{"CertDomains":"other."+DOMAIN}):self.reject(DOMAIN)
        with patch.dict(self.device,{"TailscaleIPs":PEER.local_ip+"0"}):self.reject(DOMAIN)

    def test_reject_malformed_or_unrelated_names(self):
        for domain in (None, "", DOMAIN.upper(), DOMAIN + ".", " " + DOMAIN, DOMAIN + "\n", DOMAIN + ":443",
                       "https://" + DOMAIN, "other.example.ts.net", DOMAIN + ".example.org",
                       "desktop..ts.net", "*.example.ts.net", PEER.local_ip, "--help"):
            with self.subTest(domain=domain):
                self.reject(domain)

    def test_malformed_names_rejected_even_if_reported(self):
        for domain in ("-pc.example.ts.net", "pc.example-.ts.net", "a" * 64 + ".example.ts.net",
                       "desktop.example.org", "desktop_extra.example.ts.net", "desktop.other.example.ts.net"):
            with self.subTest(domain=domain), patch.dict(self.device, {"DNSName": domain + "."}), \
                    patch.dict(self.status, {"CertDomains": [domain]}):
                self.reject(domain)

    def test_host_must_be_both_local_and_authorized(self):
        for change in ({"CertDomains": []}, {"CertDomains": ["other.example.ts.net"]},
                       {"Self": dict(self.device, DNSName="other.example.ts.net.")}):
            with self.subTest(change=change), patch.dict(self.status, change):
                self.reject(DOMAIN)

    def test_offline_or_changed_device_rejected(self):
        for change in ({"Online": False}, {"Expired": True}, {"UserID": 456},
                       {"TailscaleIPs": [PEER.ip]}, {"TailscaleIPs": []}):
            with self.subTest(change=change), patch.dict(self.device, change):
                self.reject(DOMAIN)
        with patch.dict(self.status, {"BackendState": "Stopped"}):
            self.reject(DOMAIN)

    def test_missing_status_rejected(self):
        with patch.dict(self.status, {}, clear=True):
            self.reject(DOMAIN)

    def test_context_checks_current_status_before_issue(self):
        server = object()

        def issue(domain):
            self.query.assert_called_once_with("status", "--json")
            self.assertEqual(domain, DOMAIN)
            return server

        self.issue.side_effect = issue
        self.assertEqual(trusted_phone.context(DOMAIN, PEER), (server, ":".join(["FA"] * 32)))
        self.issue.assert_called_once_with(DOMAIN)
        self.verify.assert_called_once_with(server, DOMAIN)
