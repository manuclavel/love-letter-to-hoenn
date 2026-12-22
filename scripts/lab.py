"""Run from the repository root with python3 scripts/lab.py."""
import csv, json, hashlib, shutil
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from cache import cache
from interface_assets import assets
from atlas_maps import world

points=json.loads(open('data/joins.json').read())
paths={'/':'src/index.html','/player.js':'src/player.js'}
paths['/world']='data/world.json'
for area in world['areas']+world['extra']:
    image=cache/'maps'/(area['file']+'.png')
    if image.is_file():paths['/maps/'+image.name]=image
types={'.png':'image/png','.js':'text/javascript','.flac':'audio/flac','.html':'text/html; charset=utf-8','.json':'application/json'}
for url,(mime,file) in assets():
    paths[url]=file
    types[file.suffix]=mime
tracks=[]
for t in csv.DictReader(open('data/tracks.csv')):
    key=t['archive_id']
    path=cache/(key+'.flac')
    if not path.exists() or hashlib.sha1(path.read_bytes()).hexdigest()!=t['sha1']:
        raise SystemExit(f'Expected verified recording at {path}')
    paths['/'+key+'.flac']=path
    join=points.get(key,dict(start=0,period=0,status='Bonus' if t['loop']=='unmatched' else 'One-shot'))
    if t['loop']=='marked' and key not in points:
        raise SystemExit('Run scripts/align.py first')
    tracks.append(dict(id=key,title=t['title'],artist=t['artist'],duration=float(t['duration_s']),locations=t['emerald_locations'],**join))
assert len(tracks)==136

class Lab(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path=='/tracks':
            self.send_response(200)
            self.send_header('Content-Type','application/json')
            self.end_headers()
            self.wfile.write(json.dumps(tracks).encode())
        elif self.path in paths:
            with open(paths[self.path],'rb') as f:
                self.send_response(200)
                self.send_header('Content-Type',types[Path(paths[self.path]).suffix])
                self.send_header('Content-Length',str(f.seek(0,2)))
                f.seek(0)
                self.end_headers()
                shutil.copyfileobj(f,self.wfile)
        else:
            self.send_error(404)

ThreadingHTTPServer(('127.0.0.1',8765),Lab).serve_forever()
