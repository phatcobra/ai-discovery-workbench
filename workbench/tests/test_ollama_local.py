"""All requests terminate in a mock. Never contact an installed service."""
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import ollama_local as client


NAME = "qwen3.5:4b"
LLAMA = "llama3.2:1b"


def tag(name=NAME, **changes):
    return {"name": name, "model": name, "digest": "a" * 64, **changes}


class LocalOllama(unittest.TestCase):
    def setUp(self):
        self.requests = []
        self.rows = [tag()]
        self.version = "0.32.6"
        self.info = {"capabilities": ["completion", "tools", "thinking"]}
        self.output = {
            "model": NAME, "done": True, "done_reason": "stop", "eval_count": 7,
            "prompt_eval_count": 95,
            "message": {"role": "assistant", "content": "SAET\nSBET\n-\n-\n-", "thinking": "private"}
        }
        self.status = 200
        self.raw = None
        self.factory = self.enterContext(patch.object(client.http.client, "HTTPConnection"))
        self.factory.side_effect = self.connection

    def connection(self, host, port, timeout):
        self.assertEqual((host, port), ("127.0.0.1", 11434))
        self.assertIn(timeout, (10, 600))
        conn = Mock()
        response = conn.getresponse.return_value
        response.status = self.status

        def send(method, path, body=None, headers=None):
            self.assertEqual(timeout, 600 if path == "/api/chat" else 10)
            if body is None:
                self.assertEqual(method, "GET")
            else:
                self.assertEqual((method, headers), ("POST", {"Content-Type": "application/json"}))
                body = json.loads(body)
            self.requests.append((path, body))
            payload = {
                "/api/tags": {"models": self.rows}, "/api/version": {"version": self.version},
                "/api/show": self.info, "/api/chat": self.output
            }[path]
            if path == "/api/show":
                self.assertEqual(set(body), {"model"})
            response.read.return_value = self.raw if self.raw is not None else json.dumps(payload).encode()

        conn.request.side_effect = send
        return conn

    def chats(self):
        return [body for path, body in self.requests if path == "/api/chat"]

    def test_discovery_filters_unknown_cloud_and_ambiguous_tags(self):
        self.rows = [tag(LLAMA), tag("another:cloud"), tag("gemma4:12b", remote_host="elsewhere"),
                     tag("llama3.2:3b", digest="XYZ"), tag(), tag()]
        self.assertEqual(client.available(), [LLAMA])
        self.assertEqual(self.requests, [("/api/tags", None), ("/api/show", {"model": LLAMA})])
        for unwanted in (NAME, "gemma4:12b", "llama3.2:3b", "qwen3.5", "qwen3.5:4b-cloud", None):
            with self.assertRaises(ValueError):
                client.profile(unwanted)
        self.assertEqual(self.chats(), [])

    def test_disallow_remote_or_non_chat_show_metadata(self):
        for change in ({"remote_model": "server"}, {"remote_host": "server"},
                       {"capabilities": ["embedding"]}, {"capabilities": "completion"}):
            self.info = {"capabilities": ["completion"], **change}
            self.assertEqual(client.available(), [])
            with self.assertRaises(ValueError):
                client.profile(NAME)
        self.assertEqual(self.chats(), [])

    def test_pinned_parameters_fresh_messages_no_thinking_or_retries(self):
        snapshot = client.profile(NAME)
        options = {"seed": 42, "temperature": 0.3, "num_ctx": 4096, "num_predict": 192}
        self.assertEqual(snapshot, {"model": NAME, "version": "0.32.6", "digest": "a"*64,
                                    "options": options, "think": False})
        for text in ("First", "Second — with instructions"):
            got = client.reply(snapshot, text)
            self.assertEqual(got, {"text": "SAET\nSBET\n-\n-\n-", "done_reason": "stop",
                                   "eval_count": 7, "prompt_eval_count": 95})
            self.assertEqual(self.chats()[-1], {"model": NAME, "options": options, "stream": False,
                "think": False, "messages": [{"role": "user", "content": text}]})
        self.assertEqual(len(self.chats()), 2)
        self.assertEqual(sum(path == "/api/tags" for path, _ in self.requests), 3)

    def test_non_thinking_model_blank_truncation_and_missing_usage(self):
        self.rows = [tag(LLAMA)]
        self.info = {"capabilities": ["completion", "tools"]}
        self.output = {"model": LLAMA, "message": {"role": "assistant", "content": ""},
                       "done_reason": "length", "done": True}
        snapshot = client.profile(LLAMA)
        self.assertIsNone(snapshot["think"])
        self.assertEqual(client.reply(snapshot, "Test"), {
            "text": "", "done_reason": "length", "eval_count": None, "prompt_eval_count": None})
        self.assertNotIn("think", self.chats()[0])
        self.assertEqual(len(self.chats()), 1)

    def test_changes_never_reach_chat(self):
        snapshot = client.profile(NAME)
        for changed in ({"options": {**snapshot["options"], "seed": 43}}, {"think": 0},
                        {"version": "1.0.0"}, {"model": LLAMA}, {"extra": True}):
            with self.assertRaises(ValueError):
                client.reply({**snapshot, **changed}, "Test")
        for rows in ([tag(digest="b"*64)], [tag(remote_model="other")], []):
            self.rows = rows
            with self.assertRaises(ValueError):
                client.reply(snapshot, "Test")
        self.assertEqual(self.chats(), [])

    def test_bad_completion_stops_after_single_request(self):
        snapshot = client.profile(NAME)
        original = self.output
        for change in ({"model": LLAMA}, {"message": {"role": "assistant", "content": 42}},
                       {"done": False}, {"done_reason": "other"}, {"eval_count": False},
                       {"message": {"role": "tool", "content": "private"}}, {"error": "private"}):
            self.output = {**original, **change}
            previous = len(self.chats())
            with self.assertRaises(ValueError) as err:
                client.reply(snapshot, "Test")
            self.assertNotIn("private", str(err.exception))
            self.assertEqual(len(self.chats()), previous + 1)

    def test_no_redirect_retry_or_error_leak(self):
        for status, raw in ((307, b"private"), (200, b"private"), (200, b'{"error":"private"}'),
                            (200, b'{"models":[],"models":[]}'), (200, b"x"*(client._LIMIT + 1))):
            self.status, self.raw = status, raw
            previous = len(self.requests)
            with self.assertRaises(ValueError) as err:
                client.available()
            self.assertNotIn("private", str(err.exception))
            self.assertEqual(len(self.requests), previous + 1)
        conn = Mock()
        self.factory.side_effect = None
        self.factory.return_value = conn
        conn.request.side_effect = TimeoutError("private")
        with self.assertRaises(ValueError) as err:
            client.available()
        self.assertIn("timed out after 10 seconds",str(err.exception))
        self.assertNotIn("private", str(err.exception))
        conn.request.assert_called_once()
        conn.close.assert_called_once()
