"""Loopback-only HTTP service. The browser holds the journal and history."""

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
import secrets
import sys
import threading
import time
from urllib.parse import unquote, urlsplit
import webbrowser

try:
    from .logic import ClientError, REQUEST_ID, clean_request, clean_response
    from .luna import Luna, MODEL
except ImportError:
    from logic import ClientError, REQUEST_ID, clean_request, clean_response
    from luna import Luna, MODEL

ROOT = Path(__file__).resolve().parents[1]
PUBLICATION = ROOT / "paper" / "再看一步_期末大论文.pdf"
PUBLICATION_ROUTES = {"/publication.pdf", "/" + PUBLICATION.relative_to(ROOT).as_posix()}
ASSETS = {
    "/", "/index.html", "/assets/artwork/mark.svg", "/assets/artwork/hero.webp", "/assets/artwork/archive.webp", "/assets/styles/styles.css",
    "/assets/styles/atlas.css", "/assets/atlas/atlas-engine.js", "/assets/atlas/brain-mesh.js",
    "/assets/atlas/brain-surface.webp", "/assets/atlas/brain-deep.webp",
    "/assets/evidence/evidence-messina.webp", "/assets/evidence/evidence-burklund.webp",
    "/src/app.js", "/src/domain.js", "/src/store.js", "/src/views.js", "/src/principles.js",
    "/src/motion.js", "/src/atlas-data.js", "/src/atlas.js",
}
MAX_BODY = 32_768


class LocalServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, address):
        self.luna = Luna()
        self.csrf = secrets.token_urlsafe(32)
        self.pending = {}
        self.recent_cancels = {}
        self.pending_lock = threading.Lock()
        super().__init__(address, Handler)

    @property
    def expected_host(self):
        return f"127.0.0.1:{self.server_port}"

    def register(self, job_id):
        with self.pending_lock:
            self._prune_cancels()
            if job_id in self.recent_cancels:
                raise ClientError("已取消。", "canceled", 409)
            if job_id in self.pending or len(self.pending) >= 2:
                raise ClientError("正在整理其他请求，请稍后再试。", "busy", 429)
            signal = threading.Event()
            self.pending[job_id] = signal
            return signal

    def cancel(self, job_id):
        with self.pending_lock:
            self._prune_cancels()
            signal = self.pending.get(job_id)
            if signal:
                signal.set()
            elif len(self.recent_cancels) < 128:
                # Cancellation can reach the service before the matching request.
                self.recent_cancels[job_id] = time.monotonic() + 15

    def _prune_cancels(self):
        now = time.monotonic()
        self.recent_cancels = {key: expiry for key, expiry in self.recent_cancels.items() if expiry > now}

    def finish(self, job_id):
        with self.pending_lock:
            self.pending.pop(job_id, None)

    def stop_pending(self):
        with self.pending_lock:
            for signal in self.pending.values():
                signal.set()


class Handler(BaseHTTPRequestHandler):
    server: LocalServer

    def setup(self):
        super().setup()
        self.connection.settimeout(12)

    def log_message(self, *_):
        # The service does not log event texts or prompts.
        pass

    def _headers(self, code, mime, size):
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(size))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; "
            "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
        )
        self.end_headers()

    def _send(self, code, body, mime, *, head=False):
        try:
            self._headers(code, mime, len(body))
            if not head:
                self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            # A user can close a tab while the model is preparing a draft.
            pass

    def _json(self, code, value, *, head=False):
        self._send(code, json.dumps(value, ensure_ascii=False).encode("utf-8"),
                   "application/json; charset=utf-8", head=head)

    def _host_allowed(self):
        return self.headers.get("Host") == self.server.expected_host

    def _get(self, *, head=False):
        if not self._host_allowed():
            return self._json(403, {"code": "host"}, head=head)
        try:
            path = unquote(urlsplit(self.path).path)
        except ValueError:
            return self._json(400, {"code": "path"}, head=head)
        if path == "/api/status":
            origin = self.headers.get("Origin")
            if ((origin and origin != f"http://{self.server.expected_host}") or
                    self.headers.get("Sec-Fetch-Site") in {"same-site", "cross-site"}):
                return self._json(403, {"code": "origin"}, head=head)
            return self._json(200, {
                "service": "zaikan-local", "model": MODEL, "ready": self.server.luna.ready(),
                "csrf": self.server.csrf, "publication": PUBLICATION.is_file(),
            }, head=head)
        if path in ASSETS:
            asset = ROOT / ("index.html" if path == "/" else path[1:])
        elif path in PUBLICATION_ROUTES:
            asset = PUBLICATION
        else:
            return self._json(404, {"code": "not_found"}, head=head)
        try:
            body = asset.read_bytes()
        except OSError:
            return self._json(404, {"code": "not_found"}, head=head)
        mime = mimetypes.guess_type(asset.name)[0] or "application/octet-stream"
        if asset.suffix in {".js", ".css", ".html", ".svg"}:
            mime += "; charset=utf-8"
        self._send(200, body, mime, head=head)

    def do_GET(self):
        self._get()

    def do_HEAD(self):
        self._get(head=True)

    def _read_body(self):
        if self.headers.get_content_type() != "application/json":
            raise ClientError("只接受 JSON 请求。", "content_type", 415)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= MAX_BODY:
                raise ClientError("输入超出长度限制。", "size", 413)
            data = self.rfile.read(size)
            return json.loads(data)
        except (OSError, ValueError, RecursionError):
            raise ClientError("无法读取这次请求。") from None

    def do_POST(self):
        expected_origin = f"http://{self.server.expected_host}"
        token = self.headers.get("X-Rethink-Session", "")
        if (not self._host_allowed() or self.headers.get("Origin") != expected_origin or
                self.headers.get("Sec-Fetch-Site") in {"same-site", "cross-site"} or
                not secrets.compare_digest(token.encode("latin-1"), self.server.csrf.encode("ascii"))):
            return self._json(403, {"code": "origin", "message": "请从当前本地网页重新打开后再试。"})
        if self.path not in {"/api/generate", "/api/cancel"}:
            return self._json(404, {"code": "not_found"})
        try:
            value = self._read_body()
            if self.path == "/api/cancel":
                job_id = value.get("id") if isinstance(value, dict) else None
                if not isinstance(job_id, str) or not REQUEST_ID.fullmatch(job_id):
                    raise ClientError("取消标记无效。")
                self.server.cancel(job_id)
                return self._json(200, {"ok": True})
            job_id, stage, content = clean_request(value)
            canceled = self.server.register(job_id)
            try:
                raw = self.server.luna.generate(stage, content, canceled)
                result = clean_response(stage, raw, content)
                return self._json(200, {"model": MODEL, "result": result})
            finally:
                self.server.finish(job_id)
        except ClientError as exc:
            return self._json(exc.status, {"code": exc.code, "message": str(exc)})
        except Exception as exc:
            print("请求处理失败：" + type(exc).__name__, file=sys.stderr)
            return self._json(500, {"code": "unexpected", "message": "本地服务遇到错误，可以继续手动整理。"})


def main():
    parser = argparse.ArgumentParser(description="再看一步 · 本地复盘服务")
    parser.add_argument("--port", type=int, default=8765, help="本地端口（默认 8765）")
    parser.add_argument("--open", action="store_true", help="启动后打开浏览器")
    args = parser.parse_args()
    if not 1024 <= args.port <= 65535:
        parser.error("请选择 1024–65535 之间的本地端口。")
    try:
        server = LocalServer(("127.0.0.1", args.port))
    except OSError:
        parser.exit(1, f"无法打开本地端口 {args.port}。请打开已运行的服务，或通过 --port 指定其他端口。\n")
    with server:
        address = "http://" + server.expected_host + "/"
        print(f"再看一步已启动 {address}\n关闭窗口或按 Ctrl+C 可结束服务。", flush=True)
        if args.open:
            threading.Thread(target=lambda: webbrowser.open(address), daemon=True).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\n本地服务已结束。")
        finally:
            server.stop_pending()


if __name__ == "__main__":
    main()
