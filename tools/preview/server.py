from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

here = Path(__file__).resolve().parent
resources = here.parents[1] / 'package/luci-app-zirgozar/root/www/luci-static/resources'

class Preview(SimpleHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/revision':
            files = [*here.glob('*.*'), *resources.rglob('*.js'), *resources.rglob('*.css')]
            data = str(max(f.stat().st_mtime_ns for f in files)).encode()
            self.send_response(200)
            self.end_headers()
            self.wfile.write(data)
            return
        self.directory = str(here if path in ('/', '/preview.js', '/lab.js', '/panel.js', '/panel.css') else resources)
        super().do_GET()

if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', 18761), Preview).serve_forever()

