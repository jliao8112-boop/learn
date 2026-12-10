#!/usr/bin/env python3
"""
本機無快取靜態預覽伺服器（僅使用 Python 3 內建標準庫）。
所有回應強制附帶 Cache-Control: no-store，避免測試改版時讀到瀏覽器舊快取。

使用方式：
  python scripts/dev_server.py
  python scripts/dev_server.py --port 8080 --bind 127.0.0.1
"""

import argparse
import http.server
import os
import socketserver
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent


class NoCacheRequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True


def main():
    parser = argparse.ArgumentParser(description="啟動 learn 本機無快取預覽伺服器")
    parser.add_argument("--bind", default="127.0.0.1", help="監聽位址（預設 127.0.0.1）")
    parser.add_argument("--port", type=int, default=8000, help="監聽連接埠（預設 8000）")
    args = parser.parse_args()

    os.chdir(ROOT_DIR)
    with ReusableTCPServer((args.bind, args.port), NoCacheRequestHandler) as httpd:
        print(f"🚀 learn 無快取測試伺服器已啟動：http://{args.bind}:{args.port}/ （按 Ctrl+C 關閉）")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n🛑 已關閉本機測試伺服器。")


if __name__ == "__main__":
    main()
