"""The client can receive the rejection even if its body arrives separately."""
from email.message import Message
from pathlib import Path
from unittest.mock import Mock, call, patch
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import viewer


def request(*sizes):
    h = Mock(headers=Message())
    for n in sizes:
        h.headers["Content-Length"] = str(n)
    h.rfile.read1.side_effect = [b"{", b"}"]
    return h


class RejectedWrite(unittest.TestCase):
    def test_forbidden_first_then_ignore_two_separate_bytes(self):
        h = request(2)
        viewer.UI.reject_write(h)
        self.assertTrue(h.close_connection)
        self.assertEqual(h.mock_calls[0], call.send_error(403))
        self.assertEqual(h.rfile.read1.call_args_list, [call(2), call(1)])
        h.rfile.read.assert_not_called()

    def test_no_unbounded_read(self):
        for h in (request(), request(2, 2), request(8193), request(-1), request("invalid")):
            viewer.UI.reject_write(h)
            h.send_error.assert_called_once_with(403)
            h.rfile.read1.assert_not_called()
        for key in ("Transfer-Encoding", "Expect"):
            h = request(2)
            h.headers[key] = "test"
            viewer.UI.reject_write(h)
            h.rfile.read1.assert_not_called()
        h = request(2)
        with patch.object(viewer.time, "monotonic", side_effect=[0, 0.05, 0.25]):
            viewer.UI.reject_write(h)
        h.rfile.read1.assert_called_once_with(2)
        h = request(2)
        h.rfile.read1.side_effect = TimeoutError()
        viewer.UI.reject_write(h)
        h.send_error.assert_called_once_with(403)

    def test_permission_denied_before_body_dispatch(self):
        for valid in (False, True):
            h = Mock(remote=True, path="/api/run")
            h.valid.return_value = valid
            h.authorized.return_value = False
            viewer.UI.do_POST(h)
            h.reject_write.assert_called_once_with()
            h.rfile.read.assert_not_called()


if __name__ == "__main__":
    unittest.main()
