"""Shared web interface assets for the map and music library."""
from pathlib import Path
from cache import cache

def assets():
    yield '/layers.js',('text/javascript',Path('src/layers.js'))
    yield '/layers.css',('text/css; charset=utf-8',Path('src/layers.css'))
    yield '/emerald.css',('text/css; charset=utf-8',Path('src/emerald.css'))
    yield '/emerald.js',('text/javascript',Path('src/emerald.js'))
    for path in (cache/'interface').iterdir():
        mime={'.png':'image/png','.ttf':'font/ttf','.json':'application/json'}.get(path.suffix)
        if mime and path.is_file():
            yield '/interface/'+path.name,(mime,path)

