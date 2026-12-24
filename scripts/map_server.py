"""From the repository root run python3 scripts/map_server.py."""
import json, hashlib, shutil
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from cache import cache, recordings, FRLG_TRACKS
from interface_assets import assets
paths={'/':('text/html; charset=utf-8',Path('src/map.html'))}
from dex_assets import dex_assets
paths.update(assets())
paths.update(dex_assets())
paths['/southwest.js']=('text/javascript',Path('src/southwest.js'))
for module in ('pilot-inland.js','pilot-sea.js','habitats-west.js','habitats-east.js','habitats-ocean.js'):
    paths['/'+module]=('text/javascript',Path('src')/module)
paths['/pokenav.js']=('text/javascript',Path('src/pokenav.js'))
paths['/pokenav.css']=('text/css',Path('src/pokenav.css'))
paths['/sites.js']=('text/javascript',Path('src/sites.js'))
paths['/motion.js']=('text/javascript',Path('src/motion.js'))
paths['/motion.json']=('application/json',Path('data/motion.json'))
for file in ('tiles.png','tiles.json','actors.json'):
    paths['/animations/'+file]=('image/png' if file.endswith('.png') else 'application/json',cache/'animations'/file)
points=json.loads(Path('data/joins.json').read_text())
from atlas_maps import world
all_maps=world['areas']+world['extra']
keys={m['key'] for m in all_maps}|{world['east'],world['desert'],'3-02','3-03'}
tracks={}
for t in recordings():
    key=t['archive_id']
    if key not in keys and key!='1-35':
        continue
    audio=cache/(key+'.flac')
    # Older caches have only the Ruby/Sapphire album. Leave the existing
    # unavailable state intact until the supplemental files are cached.
    if key in FRLG_TRACKS and not audio.is_file():
        continue
    if hashlib.sha1(audio.read_bytes()).hexdigest()!=t['sha1']:
        raise ValueError(f'Unexpected recording at {audio}')
    if key in keys:tracks[key]=dict(**({} if key=='3-03' else points[key]),title=t['title'],artist=t['artist'])
    paths['/'+key+'.flac']=('audio/flac',audio)
paths['/world']=('application/json',Path('data/world.json'))
for name in [m['file'] for m in all_maps]:
    paths['/'+name+'.png']=('image/png',cache/'maps'/(name+'.png'))
objects=cache/'sprites'/'objects.json'
paths['/objects']=('application/json',objects)
for entries in json.loads(objects.read_text()).values():
    for obj in entries:
        paths['/sprites/'+obj['asset']]=('image/png',objects.parent/obj['asset'])
class Map(BaseHTTPRequestHandler):
    def do_GET(self):
        # Local debug flags are query parameters, not part of the asset path.
        self.path = self.path.partition('?')[0]
        if self.path.startswith('/move-preview/'):
            from move_service import preview
            return preview(self)
        if self.path=='/join':
            self.send_response(200)
            self.send_header('Content-Type','application/json')
            self.end_headers()
            self.wfile.write(json.dumps(tracks).encode())
        elif self.path in paths:
            mime,path=paths[self.path]
            self.send_response(200)
            self.send_header('Content-Type',mime)
            self.send_header('Content-Length',str(path.stat().st_size))
            self.end_headers()
            with path.open('rb') as f:
                shutil.copyfileobj(f,self.wfile)
        else:
            self.send_error(404)
ThreadingHTTPServer(('127.0.0.1',8767),Map).serve_forever()
