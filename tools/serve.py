"""Static server for development that keeps nothing in the browser cache.

Browsers reuse an ES module they fetched before without asking, and a page that mixes old and new
modules fails to open. no-store prevents that from now on. For copies kept from an earlier server,
pages ask for their scripts and styles under /fresh/, an address no browser has stored.
"""
import http.server
import sys
from functools import partial
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORT = 8444
FRESH = "/fresh"


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        return super().translate_path(path[len(FRESH):] if path.startswith(FRESH + "/") else path)

    def do_GET(self):
        page = Path(self.translate_path(self.path))
        page = page / "index.html" if page.is_dir() else page
        if page.suffix != ".html" or not page.is_file():
            return super().do_GET()
        html = page.read_text()
        for folder in ("src", "styles"):
            html = html.replace(f'="{folder}/', f'="{FRESH}/{folder}/')
        body = html.encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else PORT
    handler = partial(NoCacheHandler, directory=str(ROOT))
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        print(f"Serving on http://127.0.0.1:{server.server_address[1]}/", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
