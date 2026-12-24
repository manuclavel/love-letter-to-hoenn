"""Compare Emerald's indoor and outdoor tile writes with the local atlas animation cache."""
from collections import Counter, defaultdict
from functools import lru_cache
import json
from pathlib import Path
import re
import sys

from atlas_maps import atlas_layout, maps, world
from cache import cache
from collision import Ground, tileset

root = Path(sys.argv[1])
code = (root/'src/tileset_anims.c').read_text()
headers = (root/'src/data/tilesets/headers.h').read_text()
callbacks = dict(re.findall(r'const struct Tileset (\w+)\s*=\s*\{[^}]*?\.callback = (\w+)', headers))
functions = dict(re.findall(r'void ((?:InitTilesetAnim|TilesetAnim|QueueAnimTiles)_\w+)\([^;]*?\)\s*\{(.*?)\n\}', code, re.S))
tables = dict(re.findall(r'(gTilesetAnims_\w+_VDests)\[\] = \{([^}]+)', code))


@lru_cache(None)
def writes(key):
    """Trace the tileset callback to the VRAM writes, independent of animation_cache.py."""
    init = callbacks[key]
    if init == 'NULL':
        return {}
    callback = re.search(r'TilesetAnimCallback = (\w+)', functions[init])[1]
    if callback == 'NULL':
        return {}
    channels = {}
    queues = set(re.findall(r'(QueueAnimTiles_\w+)\(', functions[callback]))
    if callback=='TilesetAnim_BattleDome':
        # The arena cycles palette bank 8, not tile VRAM. Check below
        # that the represented lobby never references that palette.
        assert 'BlendAnimPalette_BattleDome_FloorLights(' in functions[callback]
        return {}
    assert queues, callback
    for queue in queues:
        body = functions[queue]
        transfers = re.findall(r'AppendTilesetAnimToBuffer\(gTilesetAnims_(\w+)\[\w+\], (.*?), (\d+) \* TILE_SIZE_4BPP\)', body)
        assert len(transfers) == body.count('AppendTilesetAnimToBuffer(') > 0, queue
        for name, dest, length in transfers:
            # Flowers and windy water cycle over several destinations.
            if dest.startswith('gTilesetAnims_'):
                dest = tables[dest.split('[')[0]]
            starts = re.findall(r'TILE_OFFSET_4BPP\((NUM_TILES_IN_PRIMARY \+ )?(\d+)\)', dest)
            assert starts, dest
            for secondary, offset in starts:
                start = int(offset) + (512 if secondary else 0)
                for tile in range(start, start + int(length)):
                    channels[tile] = name.removesuffix('_B')
    return channels


layouts = {a['id']: a for a in json.loads((root/'data/layouts/layouts.json').read_text())['layouts']}
bounds = {a['file']: (a['w'], a['h']) for a in world['areas'] + world['extra']}
bounds['MirageIsland'] = bounds['Route130']
anim = json.loads((cache/'animations/tiles.json').read_text())
totals, matched = Counter(), Counter()
missing = defaultdict(set)
count = 0
for file, parts in {**maps, 'MirageIsland': maps['Route130']}.items():
    # Keep both layers. An animated water patch can still lack its bridge.
    actual = set()
    for group, coords in anim['locations'][file].items():
        g = anim['groups'][int(group)]
        for x, y in zip(coords[::2], coords[1::2]):
            actual.add((x, y, g[6]))
            if g[7]:
                actual.add((x, y, g[7][4]))
    w, h = bounds[file]
    for name, ox, oy in parts:
        count += 1
        data = json.loads((root/'data/maps'/name/'map.json').read_text())
        key = 'LAYOUT_ROUTE130_MIRAGE_ISLAND' if file == 'MirageIsland' else atlas_layout(name, data)
        layout = layouts[key]
        ground = Ground(root, layout)
        channels = writes(layout['primary_tileset']) | writes(layout['secondary_tileset'])
        blocks = [tileset(p)[1] for p in ground.paths]
        for i, cell in enumerate(ground.cells):
            row, col = divmod(i, ground.w)
            x, y = (col + ox)*16, (row + oy)*16
            if x+16 > w or y+16 > h:
                continue
            mid = cell & 1023
            block = blocks[mid//512][mid%512]
            if layout['secondary_tileset']=='gTileset_BattleDome':
                assert all(tile>>12!=8 for tile in block), (file, 'Battle Dome floor lights')
            for q in range(4):
                effects = {channels.get(tile & 1023) for tile in (block[q], block[q+4])}
                for effect in effects - {None}:
                    patch = (x + q%2*8, y + q//2*8, effect)
                    totals[effect] += 1
                    if patch in actual:
                        matched[effect] += 1
                        actual.remove(patch)
                    else:
                        missing[file, effect].add((x//16, y//16))
    assert not actual, (file, 'Unexpected animation', next(iter(actual)))

print(f'{count} source layouts including Mirage Island')
print('Matched 8px patches by effect, including both layers')
for effect in sorted(totals):
    print(f'{effect:38} {matched[effect]:>7} / {totals[effect]}')
for (file, effect), cells in sorted(missing.items()):
    print(f'Missing {effect} on {len(cells)} source metatiles in {file}')
