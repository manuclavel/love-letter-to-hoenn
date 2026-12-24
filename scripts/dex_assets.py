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
    for name in ('moves.js','move_player.js','moves.css'):
        yield '/'+name, ('text/css' if name.endswith('.css') else 'text/javascript',Path('src')/name)
    for name in ('move-battle.png','move-contest.png','move-hearts.png','moves.json'):
        yield '/pokedex/'+name, ('image/png' if name.endswith('.png') else 'application/json',cache/'pokedex'/name)
    for move in (19,33,52,55,57,63,85,89,94,144):
        name=f'move-{move}.bin'
        if (cache/'pokedex'/name).is_file():
            yield '/pokedex/'+name, ('application/octet-stream',cache/'pokedex'/name)
    for name in ('bag.json','bag.png','bag-icons.png','entries.json','berries.png','growth.png','blocks.png','tag.png','circle.png','outer.png','disc.png','game.png','sounds.json',
                 'areas.json','inventory.png','case.png','graph.png','device.png','scroll.png','garden.png','tables.png','items.png',
                 'pocket.png','pocket-bg.png','pocket-arrow.png','pocket-ball.png','pocket-empty.png','pocket-active.png'):
        yield '/berries/'+name, ('application/json' if name.endswith('.json') else 'image/png', cache/'berries'/name)
    for name in FILES:
        yield '/pokedex/' + name, ('application/json' if name.endswith('.json') else 'application/octet-stream' if name.endswith('.bin') else 'image/png', cache / 'pokedex' / name)
    for name, mime in [('bag.js','text/javascript'),('bag.css','text/css; charset=utf-8'),('blender.js','text/javascript'),('berries.js','text/javascript'),('berries.css','text/css; charset=utf-8'),('pokedex.js', 'text/javascript'), ('pokedex.css', 'text/css; charset=utf-8')]:
        yield '/' + name, (mime, Path('src') / name)
