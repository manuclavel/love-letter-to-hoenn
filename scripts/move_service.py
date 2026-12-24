"""Only the ten move demonstrations are available to the loopback preview."""
import re
import subprocess
import sys
import threading
from functools import lru_cache
from pathlib import Path

PILOTS=(19,33,52,55,57,63,85,89,94,144)
worker=threading.BoundedSemaphore(2)

@lru_cache(maxsize=12)
def frames(args):
    with worker:
        return subprocess.run([sys.executable,str(Path(__file__).with_name('move_render.py')),*map(str,args)],
                              check=True,stdout=subprocess.PIPE,timeout=60).stdout

def preview(http):
    match=re.fullmatch(r'/move-preview/(\d{1,3})/(\d{1,3})/(\d{1,3})/(\d{1,2})/([0-3])',http.path)
    if not match or http.headers.get('Sec-Fetch-Site') not in ('same-origin','none',None):
        return http.send_error(404)
    args=tuple(map(int,match.groups()))
    if args[0] not in PILOTS or not all(1<=n<=251 or 277<=n<=411 for n in args[1:3]) or args[3]>18:
        return http.send_error(400)
    try:
        data=frames(args)
    except subprocess.SubprocessError:
        return http.send_error(503)
    http.send_response(200)
    http.send_header('Content-Type','application/octet-stream')
    http.send_header('Content-Length',str(len(data)))
    http.send_header('Cache-Control','private, max-age=3600')
    http.end_headers()
    try:
        http.wfile.write(data)
    except (BrokenPipeError,ConnectionResetError):
        pass
