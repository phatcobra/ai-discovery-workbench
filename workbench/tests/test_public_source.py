"""Offline transport checks with no socket or dataset download."""
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import public_source

SOURCE = "https://github.com/owner/research/releases/download/v1/public.json"


def response(status, data=b"", location=None):
    reply = MagicMock()
    reply.__enter__.return_value = reply
    reply.status = status
    reply.read.side_effect = lambda limit: data[:limit]
    reply.getheader.return_value = location
    return reply


@patch.object(public_source, "HTTPSConnection")
class DownloadTests(unittest.TestCase):
    def test_rejects_outside_hosts_and_non_tls_before_request(self, connect):
        for value in ("file:///offline.json", "http://github.com/x", "https://github.com:444/",
                      "https://example.invalid/", "https://github.com.example.invalid/x",
                      "https://@github.com/x"):
            with self.subTest(url=value), self.assertRaises(ValueError):
                public_source.download(value, timeout=2, limit=4)
        connect.assert_not_called()

    def test_cross_origin_redirect_is_checked_before_second_request(self, connect):
        conn = connect.return_value
        for location in ("http://github.com/x", "https://example.invalid/",
                         "https://huggingface.co/x", "//127.0.0.1/"):
            conn.getresponse.return_value = response(302, location=location)
            with self.subTest(target=location), self.assertRaises(ValueError):
                public_source.download(SOURCE, timeout=2, limit=4)
        self.assertEqual(connect.call_count, 4)
        self.assertEqual(conn.close.call_count, 4)

    def test_release_assets_and_exact_size_boundary(self, connect):
        conn = connect.return_value
        conn.getresponse.side_effect = [
            response(302, location="https://release-assets.githubusercontent.com/x?part=1"),
            response(200, b"good"), response(200, b"extra"),
        ]
        self.assertEqual(public_source.download(SOURCE, timeout=2, limit=4), b"good")
        self.assertEqual(conn.request.call_args.args, ("GET", "/x?part=1"))
        with self.assertRaisesRegex(ValueError, "size limit"):
            public_source.download(SOURCE, timeout=2, limit=4)
        self.assertEqual(conn.close.call_count, 3)

    def test_repeated_redirects_stop_and_http_errors_fail_closed(self, connect):
        conn = connect.return_value
        conn.getresponse.return_value = response(302, location="/loop")
        with self.assertRaisesRegex(ValueError, "Too many"):
            public_source.download(SOURCE, timeout=2, limit=4)
        self.assertEqual(connect.call_count, 5)
        conn.getresponse.return_value = response(404, b"body")
        with self.assertRaisesRegex(ValueError, "HTTP 404"):
            public_source.download(SOURCE, timeout=2, limit=4)


if __name__ == "__main__":
    unittest.main()
