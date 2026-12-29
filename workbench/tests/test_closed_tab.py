"""A disconnected status request must not be followed by a second HTTP response."""
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import viewer


class TabClose(unittest.TestCase):
    def test_disconnect_during_headers_or_body(self):
        for exc in (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
            for stage in ("headers", "body"):
                h=Mock(close_connection=False)
                (h.end_headers if stage=="headers" else h.wfile.write).side_effect=exc()
                viewer.UI.reply(h,"application/json",b"{}")
                self.assertTrue(h.close_connection)
                h.send_response.assert_called_once_with(200)
                self.assertEqual(h.wfile.write.call_count, int(stage=="body"))

    def test_other_errors_are_still_visible(self):
        h=Mock(close_connection=False)
        h.wfile.write.side_effect=PermissionError()
        with self.assertRaises(PermissionError):
            viewer.UI.reply(h,"application/json",b"{}")


if __name__=="__main__":
    unittest.main()
