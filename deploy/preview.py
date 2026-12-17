#!/usr/bin/env python3
"""Only serve the packaged static site, and only on this computer."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import argparse
import os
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
         ".wasm": "application/wasm", ".js": "application/javascript", ".bin": "application/octet-stream"}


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
        url = urlsplit(self.path)
        candidate = Path(self.translate_path(self.path)).resolve()
        base = Path(self.directory).resolve()
        if base not in candidate.parents and candidate != base:
            self.send_error(404)
            return None
        if (url.path != "/" and candidate.is_dir()) or candidate.name.startswith("."):
            self.send_error(404)
            return None
        return super().send_head()


def main():
    p = argparse.ArgumentParser(description="iSkiing · 仅本机可见的静态站点预览")
    site=HERE/"payload"/"site"
    p.add_argument("--site", type=Path, default=(site if site.is_dir() else HERE.parent/"dist"))
    p.add_argument("--port", type=int, default=4173)
    p.add_argument("--open", action="store_true", help="打开默认浏览器")
    args=p.parse_args()
    path=args.site.resolve()
    if not (path/"index.html").is_file() or not (path/"resorts/yunding/model.glb").is_file():
        p.error("未找到完整站点文件，请先构建或完整解压部署包。")
    with PreviewServer(("127.0.0.1",args.port),partial(Site,directory=os.fspath(path))) as srv:
        url="http://127.0.0.1:%d/" % srv.server_address[1]
        print("iSkiing.me  "+url+"  按 Ctrl+C 结束预览。",flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__=="__main__":
    main()
