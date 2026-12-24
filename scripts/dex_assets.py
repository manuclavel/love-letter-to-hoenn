"""Only serve the compiled web assets. No raw decompilation files."""
from pathlib import Path
from cache import cache

# Deliberate allowlist used by both the local server and the Pages exporter.
FILES = ('entries.json', 'fronts.png', 'icons.png', 'footprints.png', 'may.png', 'brendan.png',
         'info.png', 'size.png', 'region.png', 'area_marker.png', 'area_glow.png',
         'area_unknown.png', 'title.png', 'selection.png', 'tabs.png', 'cry.png', 'needle.png', 'play.png')
# A pack holds eight complete source WAVs. This keeps the static
# site below the existing Direct Upload file limit without transcoding.
PACK_SIZE = 8
CRIES = tuple(f'cries-{i:03}.bin' for i in range(1,387,PACK_SIZE))
FILES += CRIES


def dex_assets():
    for name in ('bag.json','bag.png','bag-icons.png','inventory.png','pocket-ball.png','sounds.json'):
        yield '/berries/'+name, ('application/json' if name.endswith('.json') else 'image/png', cache/'berries'/name)
    for name in FILES:
        yield '/pokedex/' + name, ('application/json' if name.endswith('.json') else 'application/octet-stream' if name.endswith('.bin') else 'image/png', cache / 'pokedex' / name)
    for name, mime in [('bag.js','text/javascript'),('bag.css','text/css; charset=utf-8'),('pokedex.js', 'text/javascript'), ('pokedex.css', 'text/css; charset=utf-8')]:
        yield '/' + name, (mime, Path('src') / name)
