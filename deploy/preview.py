#!/usr/bin/env python3
"""Only serve the packaged static site, and only on this computer."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import argparse
import os
import base64
import hashlib
import re
import webbrowser

HERE = Path(__file__).resolve().parent
HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Content-Security-Policy": "default-src 'self'; img-src 'self' blob: data:; "
        "style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; "
        "connect-src 'self' blob: data:; worker-src 'self' blob:; "
        "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'none'",
}
TYPES = {".glb": "model/gltf-binary", ".woff2": "font/woff2", ".webp": "image/webp",
         ".pdf": "application/pdf", ".wasm": "application/wasm", ".js": "application/javascript", ".bin": "application/octet-stream"}


class PreviewServer(ThreadingHTTPServer):
    # A browser can open six connections for a navigation, in addition to a
    # previous tab and speculative connections. Keep loopback bursts queued.
    request_queue_size=48


class Site(SimpleHTTPRequestHandler):
    protocol_version="HTTP/1.1"
    timeout=20
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, **TYPES}

    def end_headers(self):
        for key, value in HEADERS.items():
            self.send_header(key, value)
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404)
        return None

    def send_head(self):
        self.remaining = None
        url = urlsplit(self.path)
        candidate = Path(self.translate_path(self.path)).resolve()
        base = Path(self.directory).resolve()
        if base not in candidate.parents and candidate != base:
            self.send_error(404)
            return None
        if (url.path not in ("/", "/carve/") and candidate.is_dir()) or candidate.name.startswith("."):
            self.send_error(404)
            return None
        # Safari seeks via single byte-range requests, including its initial
        # two-byte probe. Mirror the production server for actual movie playback.
        byte_range = self.headers.get("Range", "")
        if candidate.suffix.lower() == ".mp4" and candidate.is_file() and byte_range:
            match = re.fullmatch(r"bytes=(\d{0,18})-(\d{0,18})", byte_range)
            if match and any(match.groups()):
                size = candidate.stat().st_size
                left, right = match.groups()
                start = int(left) if left else max(0, size - int(right))
                end = min(size - 1, int(right)) if left and right else size - 1
                if start > end:
                    self.send_response(416)
                    self.send_header("Content-Range", "bytes */%d" % size)
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return None
                self.remaining = end - start + 1
                self.send_response(206)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Type", "video/mp4")
                self.send_header("Content-Length", str(self.remaining))
                self.send_header("Content-Range", "bytes %d-%d/%d" % (start, end, size))
                self.end_headers()
                stream = candidate.open("rb")
                stream.seek(start)
                return stream
        return super().send_head()

    def copyfile(self, source, outputfile):
        if self.remaining is None:
            return super().copyfile(source, outputfile)
        while self.remaining:
            chunk = source.read(min(65536, self.remaining))
            if not chunk:
                break
            outputfile.write(chunk)
            self.remaining -= len(chunk)


def main():
    p = argparse.ArgumentParser(description="爱滑雪么 · 仅本机可见的静态站点预览")
    site=HERE/"payload"/"site"
    p.add_argument("--site", type=Path, default=(site if site.is_dir() else HERE.parent/"dist"))
    p.add_argument("--port", type=int, default=4173)
    p.add_argument("--open", action="store_true", help="打开默认浏览器")
    args=p.parse_args()
    path=args.site.resolve()
    if not (path/"index.html").is_file() or not (path/"resorts/yunding/model.glb").is_file():
        p.error("未找到完整站点文件，请先构建或完整解压部署包。")
    match=re.search(rb'<script data-loader\b[^>]*>(.*?)</script>',(path/"index.html").read_bytes(),re.DOTALL)
    if match:
        digest=base64.b64encode(hashlib.sha256(match.group(1)).digest()).decode("ascii")
        csp=HEADERS["Content-Security-Policy"]
        HEADERS["Content-Security-Policy"]=csp.replace("'wasm-unsafe-eval';","'wasm-unsafe-eval' 'sha256-"+digest+"';")
    with PreviewServer(("127.0.0.1",args.port),partial(Site,directory=os.fspath(path))) as srv:
        url="http://127.0.0.1:%d/" % srv.server_address[1]
        print("iskiing.me  "+url+"  按 Ctrl+C 结束预览。",flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__=="__main__":
    main()
