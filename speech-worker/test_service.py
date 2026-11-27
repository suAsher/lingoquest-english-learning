import http.client
import json
import threading
import time
import unittest
from unittest.mock import Mock

from service import InferenceGate, SpeechServer, make_handler
from test_validation import request


class GateTest(unittest.TestCase):
    def test_lock_lasts_until_work_finishes_and_timeout_terminates(self):
        exit_process = Mock()
        gate = InferenceGate(.04, exit_process)
        with gate.claim():
            with self.assertRaises(BlockingIOError):
                with gate.claim():
                    pass
            time.sleep(.08)
            exit_process.assert_called_once_with(70)
        with gate.claim():
            pass

    def test_success_cancels_watchdog_even_exception(self):
        exit_process = Mock()
        gate = InferenceGate(.04, exit_process)
        with self.assertRaises(ValueError):
            with gate.claim():
                raise ValueError("private input")
        time.sleep(.08)
        exit_process.assert_not_called()


class ServiceTest(unittest.TestCase):
    def setUp(self):
        self.engine = Mock()
        self.engine.assess.return_value = {"provider": "local", "status": "assessed"}
        self.gate = InferenceGate(1, Mock())
        self.server = SpeechServer(("127.0.0.1", 0), make_handler(self.engine, self.gate))
        self.port = self.server.server_port
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()

    def call(self, method="POST", path="/assess", body=None, headers=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=2)
        payload = json.dumps(request() if body is None else body)
        connection.request(method, path, payload if method == "POST" else None,
                           {"Content-Type": "application/json", **(headers or {})})
        response = connection.getresponse()
        content = response.read()
        connection.close()
        return response, json.loads(content)

    def test_valid_request_and_health(self):
        response, data = self.call()
        self.assertEqual(response.status, 200)
        self.assertEqual(data["provider"], "local")
        self.assertEqual(response.getheader("Cache-Control"), "no-store")
        self.assertEqual(self.call("GET", "/health")[1]["ready"], True)

    def test_paths_methods_and_content_type(self):
        self.assertEqual(self.call("GET", "/assess")[0].status, 404)
        self.assertEqual(self.call("POST", "/bad")[0].status, 404)
        self.assertEqual(self.call("PUT", "/assess")[0].status, 405)
        self.assertEqual(self.call(headers={"Content-Type": "text/plain"})[0].status, 400)
        self.engine.assess.assert_not_called()

    def test_foreign_origin_or_host_is_rejected(self):
        for headers in [{"Origin": "https://example.com"}, {"Host": "example.com"},
                        {"Sec-Fetch-Site": "cross-site"}]:
            self.assertEqual(self.call(headers=headers)[0].status, 403)
        self.engine.assess.assert_not_called()

    def test_invalid_body_and_duplicate_json_are_rejected(self):
        self.assertEqual(self.call(body={})[0].status, 400)
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=2)
        connection.request("POST", "/assess", '{"x":1,"x":2}', {"Content-Type": "application/json"})
        self.assertEqual(connection.getresponse().status, 400)
        connection.close()

    def test_busy_is_rejected_without_inference(self):
        with self.gate.claim():
            response, data = self.call()
        self.assertEqual(response.status, 429)
        self.assertEqual(data["error"], "busy")
        self.engine.assess.assert_not_called()

    def test_disconnect_does_not_release_cpu_lock_early(self):
        started, finish = threading.Event(), threading.Event()

        def waiting_engine(_request):
            started.set()
            finish.wait(.8)
            return {"provider": "local"}

        self.engine.assess.side_effect = waiting_engine
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=2)
        connection.request("POST", "/assess", json.dumps(request()), {"Content-Type": "application/json"})
        self.assertTrue(started.wait(.5))
        connection.close()
        self.assertEqual(self.call()[0].status, 429)
        finish.set()

    def test_invalid_utf8_and_short_body_rejected(self):
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=2)
        connection.request("POST", "/assess", b"\xff", {"Content-Type": "application/json"})
        self.assertEqual(connection.getresponse().status, 400)
        connection.close()

    def test_inference_error_is_redacted(self):
        self.engine.assess.side_effect = RuntimeError("private reference or model path")
        response, data = self.call()
        self.assertEqual(response.status, 503)
        self.assertEqual(data, {"error": "unavailable"})

    def test_oversized_and_transfer_encoded_body_rejected(self):
        for headers in [{"Content-Length": "1400001"}, {"Transfer-Encoding": "chunked"},
                        {"Content-Length": "nope"}]:
            self.assertEqual(self.call(headers=headers)[0].status, 400)


if __name__ == "__main__":
    unittest.main()
