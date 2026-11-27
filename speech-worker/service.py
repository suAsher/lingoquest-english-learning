"""Loopback-only, bounded speech inference. Never logs audio or reference text."""
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import socket
import threading

from validation import InvalidRequest, MAX_BODY_BYTES, parse_request


class InferenceGate:
    def __init__(self, deadline=45, terminate=None):
        self.lock = threading.Lock()
        self.deadline = deadline
        self.terminate = terminate or os._exit

    @contextmanager
    def claim(self):
        if not self.lock.acquire(blocking=False):
            raise BlockingIOError()
        # Native model inference cannot be cancelled safely from a Python thread.
        # Kill only this dedicated worker on deadline; systemd restarts it cleanly.
        timer = threading.Timer(self.deadline, self.terminate, args=(70,))
        timer.daemon = True
        timer.start()
        try:
            yield
        finally:
            timer.cancel()
            self.lock.release()


class SpeechServer(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 8

    def __init__(self, address, handler):
        self.slots = threading.BoundedSemaphore(8)
        super().__init__(address, handler)

    def get_request(self):
        connection, address = super().get_request()
        connection.settimeout(5)
        return connection, address

    def process_request(self, connection, address):
        if not self.slots.acquire(blocking=False):
            self.shutdown_request(connection)
            return
        try:
            super().process_request(connection, address)
        except Exception:
            self.slots.release()
            raise

    def process_request_thread(self, connection, address):
        try:
            super().process_request_thread(connection, address)
        finally:
            self.slots.release()

    def handle_error(self, request, client_address):
        # Base implementation prints tracebacks that may include request context.
        pass


def unique_object(pairs):
    values = dict(pairs)
    if len(values) != len(pairs):
        raise InvalidRequest()
    return values


def make_handler(engine, gate):
    class Handler(BaseHTTPRequestHandler):
        server_version = "LingoQuestSpeech"
        sys_version = ""

        def log_message(self, format_string, *args):
            pass

        def send_json(self, status, body):
            data = json.dumps(body, ensure_ascii=False, allow_nan=False).encode()
            self.close_connection = True
            try:
                self.send_response(status)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(data)))
                self.send_header("Cache-Control", "no-store")
                self.send_header("Connection", "close")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError, socket.timeout):
                pass

        def allowed(self):
            valid_hosts = (f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}")
            return (self.client_address[0] == "127.0.0.1" and
                    len(self.headers.get_all("Host", [])) == 1 and self.headers.get("Host") in valid_hosts and
                    self.headers.get("Origin") is None and self.headers.get("Sec-Fetch-Site") is None)

        def do_GET(self):
            if not self.allowed():
                return self.send_json(403, {"error": "forbidden"})
            if self.path != "/health":
                return self.send_json(404, {"error": "not_found"})
            self.send_json(200, {"ready": True, "provider": "local", "modelVersion": "phoneme-comparison-v1"})

        def read_input(self):
            if (self.headers.get("Content-Type") != "application/json" or
                    self.headers.get("Transfer-Encoding") is not None or
                    len(self.headers.get_all("Content-Length", [])) != 1):
                raise InvalidRequest()
            try:
                length = int(self.headers["Content-Length"])
                if not 0 < length <= MAX_BODY_BYTES:
                    raise InvalidRequest()
                payload = self.rfile.read(length)
                if len(payload) != length:
                    raise InvalidRequest()
                body = json.loads(payload, object_pairs_hook=unique_object)
                return parse_request(body)
            except (ValueError, UnicodeError, socket.timeout, RecursionError):
                raise InvalidRequest() from None

        def do_POST(self):
            if not self.allowed():
                return self.send_json(403, {"error": "forbidden"})
            if self.path != "/assess":
                return self.send_json(404, {"error": "not_found"})
            try:
                request = self.read_input()
            except InvalidRequest:
                return self.send_json(400, {"error": "invalid_request"})
            try:
                with gate.claim():
                    result = engine.assess(request)
                self.send_json(200, result)
            except BlockingIOError:
                self.send_json(429, {"error": "busy"})
            except Exception:
                self.send_json(503, {"error": "unavailable"})

        def unsupported(self):
            self.send_json(405, {"error": "method_not_allowed"})

        do_PUT = do_DELETE = do_PATCH = do_HEAD = do_OPTIONS = unsupported

    return Handler


def main():
    from asr import EnglishAsr
    from assessment import Assessor
    from phonemes import PhonemeRecognizer

    root = Path(os.environ.get("LINGOQUEST_SPEECH_MODELS", "/opt/lingoquest/speech-models"))
    engine = Assessor(EnglishAsr(root / "asr"), PhonemeRecognizer(root / "phoneme"))
    server = SpeechServer(("127.0.0.1", 8790), make_handler(engine, InferenceGate()))
    print("Local speech models ready on loopback", flush=True)
    server.serve_forever(poll_interval=.5)


if __name__ == "__main__":
    main()
