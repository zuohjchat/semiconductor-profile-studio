import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import health


class HealthTests(unittest.TestCase):
    def test_failure_is_visible_without_stopping_other_checks(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(health, "ROOT", Path(folder)), \
                patch.object(health, "scan", side_effect=FileNotFoundError), \
                patch.object(health, "review", return_value=(None, [])), \
                patch.object(health, "execute", side_effect=[0, 0, 2, 0, 0]), \
                contextlib.redirect_stdout(io.StringIO()) as terminal:
            self.assertEqual(health.run_check(), 1)
            report = json.loads((Path(folder) / "health.json").read_text(encoding="utf8"))
            self.assertEqual(report["status"], "failed")
            self.assertEqual([s["status"] for s in report["stages"]],
                             ["failed", "skipped", "passed", "passed", "failed", "passed", "passed"])
            self.assertIn("TypeScript 失敗", terminal.getvalue())
            self.assertIn("API 通過", terminal.getvalue())

    def test_local_proxy_isolation(self):
        import os
        with patch.dict(os.environ, {"ALL_PROXY": "socks5://localhost:1", "NO_PROXY": "internal"}, clear=True):
            env = health.local_test_env()
            self.assertNotIn("ALL_PROXY", env)
            self.assertIn("ALL_PROXY", os.environ)
            self.assertIn("internal", env["NO_PROXY"])
            self.assertIn("127.0.0.1", env["NO_PROXY"])

    def test_reserved_port(self):
        import socket
        from doctor import port_in_use, parse_port
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            self.assertTrue(port_in_use(sock.getsockname()[1]))
        for value in ("bad", "0", "65536"):
            with self.assertRaises(SystemExit):
                parse_port(value)

    def test_review_includes_tracked_and_new_files(self):
        with patch("health.subprocess.check_output", side_effect=["abc", "backend/tests/a.py", "scripts/b.py"]):
            base, findings = health.review()
        self.assertEqual(base, "abc")
        self.assertEqual([i["file"] for i in findings], ["backend/tests/a.py", "scripts/b.py"])
        self.assertTrue(all(i["severity"] == "warning" for i in findings))
