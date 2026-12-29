"""Phone TLS tests use only in-memory handshakes. No sockets or OS trust changes."""
import hashlib
import importlib.util
import ssl
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
spec = importlib.util.spec_from_file_location("phone_tls", Path(__file__).resolve().parents[1] / "phone_tls.py")
tls = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tls)
IP = "192.168.7.9"


def handshake(server, hostname, public_cert):
    client = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    if public_cert:
        client.load_verify_locations(cadata=public_cert)
    ci, co, si, so = (ssl.MemoryBIO() for _ in range(4))
    peer = client.wrap_bio(ci, co, server_hostname=hostname)
    host = server.wrap_bio(si, so, server_side=True)
    for _ in range(30):
        complete = True
        for side, outgoing, incoming in [(peer, co, si), (host, so, ci)]:
            try:
                side.do_handshake()
            except ssl.SSLWantReadError:
                complete = False
            if outgoing.pending:
                incoming.write(outgoing.read())
        if complete:
            return peer
    raise AssertionError("In-memory handshake stalled")


class PhoneTLS(unittest.TestCase):
    bad = ("172.15.255.255", "172.32.0.1", "169.254.1.3", "100.64.0.1", "127.0.0.1",
           "0.0.0.0", "::", "::1", "::ffff:192.168.7.9", "8.8.8.8", "224.0.0.1",
           "10.2.03.4", "10.1.2.3/24", "10.1.2.3\nDNS.2=example.org", "10.0.0.1;exit", None, 10)

    def test_address_filter(self):
        good = ["10.0.0.2", "10.0.0.11", "172.16.0.1", "172.31.255.254", IP]
        with patch.object(tls, "_local_unicast", return_value=[IP, *self.bad, *reversed(good)]):
            self.assertEqual(tls.addresses(), good)

    def test_enumeration_failure(self):
        for failure in [FileNotFoundError(), TimeoutError("enumerate")]:
            with patch.object(tls, "_local_unicast", side_effect=failure):
                self.assertEqual(tls.addresses(), [])

    def test_invalid_input_rejected_before_launch(self):
        with patch.object(tls, "_openssl") as lookup, patch.object(tls, "_execute") as execute:
            for bad in self.bad:
                with self.subTest(ip=bad), self.assertRaisesRegex(RuntimeError, "RFC 1918"):
                    tls.context(bad)
            lookup.assert_not_called()
            execute.assert_not_called()

    def test_missing_openssl(self):
        with (
            patch.object(tls.shutil, "which", return_value=None),
            patch.object(Path, "is_file", return_value=False),
            self.assertRaisesRegex(RuntimeError, "unavailable"),
        ):
            tls.context(IP)

    def test_generation_failure_sanitized_and_cleaned_up(self):
        for failure in [TimeoutError("secret"), OSError("secret")]:
            with patch.object(tls, "_openssl", return_value="mock"), patch.object(tls, "_execute", side_effect=failure) as execute:
                with self.assertRaisesRegex(RuntimeError, "generation failed") as exc:
                    tls.context(IP)
                self.assertNotIn("secret", str(exc.exception))
                self.assertFalse(execute.call_args.kwargs["cwd"].exists())

    def test_reject_unencrypted_material(self):
        def simulate(command, *, stdin, cwd):
            (cwd / "encrypted.pem").write_bytes(b"-----BEGIN PRIVATE KEY-----")

        with patch.object(tls, "_openssl", return_value="mock"), patch.object(tls, "_execute", side_effect=simulate) as execute:
            with self.assertRaisesRegex(RuntimeError, "protect"):
                tls.context(IP)
            self.assertFalse(execute.call_args.kwargs["cwd"].exists())

    def test_real_leaf_and_handshake_without_sockets(self):
        try:
            tls._openssl()
        except RuntimeError:
            self.skipTest("OpenSSL unavailable")
        real = tls._execute
        public = []
        folders = []

        def capture_public(command, *, stdin, cwd):
            self.assertNotIn(stdin.strip().decode("ascii"), command)
            result = real(command, stdin=stdin, cwd=cwd)
            folders.append(cwd)
            public.append((cwd / "server.pem").read_text("ascii"))
            return result

        with patch.object(tls, "_execute", new=capture_public):
            server, fingerprint = tls.context(IP)
            _, another = tls.context(IP)
        self.assertFalse(any(directory.exists() for directory in folders))
        self.assertNotEqual(fingerprint, another)
        self.assertRegex(fingerprint, r"^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$")
        self.assertGreaterEqual(server.minimum_version, ssl.TLSVersion.TLSv1_2)
        peer = handshake(server, IP, public[0])
        leaf = peer.getpeercert()
        self.assertEqual(leaf["subjectAltName"], (("IP Address", IP),))
        self.assertEqual(leaf["issuer"], leaf["subject"])
        self.assertEqual(ssl.cert_time_to_seconds(leaf["notAfter"]) -
                         ssl.cert_time_to_seconds(leaf["notBefore"]), 86400)
        self.assertEqual(hashlib.sha256(peer.getpeercert(binary_form=True)).digest().hex(":").upper(), fingerprint)
        for target, trust in [("192.168.7.8", public[0]), (IP, None), (IP, public[1])]:
            with self.assertRaises(ssl.SSLCertVerificationError):
                handshake(server, target, trust)
