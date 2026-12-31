#!/usr/bin/env python3
"""《拾星》线上静态站点：HTTPS 静态文件服务器（仅用标准库，无第三方依赖）。

环境变量：
  PORT        监听端口（默认 37821，腾讯云防火墙已放行）
  TLS_CERT    PEM 证书链路径
  TLS_KEY     私钥路径
  ROOT        站点根目录（默认本文件所在目录）
"""
import http.server
import os
import ssl
import sys
import mimetypes

ROOT = os.environ.get('ROOT') or os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get('PORT', '37821'))
CERT = os.environ.get('TLS_CERT', '/home/ubuntu/suwen/certs/wenpingan.online_bundle.crt')
KEY = os.environ.get('TLS_KEY', '/home/ubuntu/suwen/certs/wenpingan.online.key')

mimetypes.add_type('image/webp', '.webp')
mimetypes.add_type('application/manifest+json', '.webmanifest')


class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def end_headers(self):
        path = self.path.split('?', 1)[0]
        # 页面与图标不缓存（改版即时生效）；插画、脚本等静态资源缓存 7 天
        if path in ('/', '/index.html') or path.endswith('.png') and 'icon' in path:
            self.send_header('Cache-Control', 'no-cache')
        else:
            self.send_header('Cache-Control', 'public, max-age=604800')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write('%s - %s\n' % (self.address_string(), fmt % args))


def main():
    for p in (CERT, KEY):
        if not os.path.isfile(p):
            sys.exit('TLS file not found: ' + p)

    handler = lambda *a, **kw: Handler(*a, directory=ROOT, **kw)  # noqa: E731
    httpd = http.server.ThreadingHTTPServer(('0.0.0.0', PORT), handler)
    httpd.daemon_threads = True

    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    ctx.load_cert_chain(certfile=CERT, keyfile=KEY)
    httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)

    print('shixing serving %s on https://0.0.0.0:%d' % (ROOT, PORT), flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
