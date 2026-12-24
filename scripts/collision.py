"""Read collision, directional barriers and foreground pixels from Emerald."""
from functools import lru_cache
import re
import struct
from PIL import Image


@lru_cache(None)
def tables(root):
    data = root/'src/data/tilesets'
    headers = (data/'headers.h').read_text()
    definitions = dict(re.findall(r'const struct Tileset (\w+)\s*=\s*\{([^}]+)', headers))
    paths = dict(re.findall(r'(\w+)\[\] = INCBIN_U16\("([^"]+)"', (data/'metatiles.h').read_text()))
    folders = {name:(root/paths[re.search(r'\.metatiles = (\w+)', body)[1]]).parent
               for name,body in definitions.items() if '.metatiles = gMetatiles_' in body}
    names = re.findall(r'^\s*(MB_\w+)', (root/'include/constants/metatile_behaviors.h').read_text(), re.M)
    code = (root/'src/metatile_behavior.c').read_text()
    barriers = {}
    for d,side in zip('URDL', ('North','East','South','West')):
        body = re.search(r'MetatileBehavior_Is'+side+r'Blocked\([^)]*\)\s*\{([^}]+)', code)[1]
        barriers[d] = {names.index(n) for n in re.findall(r'\bMB_\w+', body)}
    priorities = re.search(r'sElevationToPriority\[\] = \{([^}]+)', (root/'src/event_object_movement.c').read_text())[1]
    return folders, barriers, list(map(int,re.findall(r'\d+', priorities)))


@lru_cache(None)
def tileset(path):
    attrs = [a for a, in struct.iter_unpack('<H', (path/'metatile_attributes.bin').read_bytes())]
    blocks = list(struct.iter_unpack('<8H', (path/'metatiles.bin').read_bytes()))
    with Image.open(path/'tiles.png') as image:
        assert image.mode == 'P'
        return attrs, blocks, image.width, image.tobytes()


@lru_cache(None)
def foreground_tile(paths, tile):
    """Opaque runs in one 8px BG1 tile. Index zero is transparent."""
    idx = tile & 1023
    _, _, stride, pixels = tileset(paths[idx//512])
    row, col = divmod(idx%512, stride//8)
    runs = []
    for y in range(8):
        start = (8*row + (7-y if tile & 2048 else y))*stride + 8*col
        run = None
        for x in range(9):
            if x < 8 and pixels[start+(7-x if tile & 1024 else x)] & 15:
                if run is None:
                    run = x
            elif run is not None:
                runs.append((run, y, x-run))
                run = None
    return runs


class Ground:
    def __init__(self, root, layout):
        folders, self.barriers, self.priorities = tables(root)
        self.paths = tuple(folders[layout[k]] for k in ('primary_tileset','secondary_tileset'))
        self.volcanic = layout['secondary_tileset'] == 'gTileset_Lavaridge'
        self.w, self.h = layout['width'], layout['height']
        self.cells = struct.unpack(f'<{self.w*self.h}H', (root/layout['blockdata_filepath']).read_bytes())

    def cell(self, x, y):
        return self.cells[y*self.w+x] if 0 <= x < self.w and 0 <= y < self.h else 0xc00

    def attributes(self, cell):
        mid = cell & 1023
        return tileset(self.paths[mid//512])[0][mid%512]

    def can_step(self, src, dst, direction, elevation):
        if (src | dst) & 0xc00:
            return False
        # Transition cells can meet either level. A multi-level bridge
        # preserves the actor's current elevation instead of setting it to 15.
        levels = {v for v in (src>>12, dst>>12, elevation) if v not in (0,15)}
        if len(levels) > 1:
            return False
        opposite = {'U':'D','D':'U','L':'R','R':'L'}
        return (self.attributes(src) & 255 not in self.barriers[direction] and
                self.attributes(dst) & 255 not in self.barriers[opposite[direction]])

    def elevation(self, x, y, event):
        z = self.cell(x, y)>>12
        return event['elevation'] if z in (0,15) else z

    def foreground(self, x, y, elevation, width, height):
        """Return the BG1 runs in sprite coordinates, including both sides of a bike."""
        if self.priorities[elevation] < 2:
            return []
        runs = []
        left, top = x*16+8-width//2, (y+1)*16-height
        for j in range(0, height, 8):
            for i in range(0, width, 8):
                u, v = left+i, top+j
                if not (0 <= u < 16*self.w and 0 <= v < 16*self.h):
                    continue
                cell = self.cell(u//16, v//16)
                # field_camera.c puts COVERED tiles entirely below sprites.
                if self.attributes(cell)>>12 == 1:
                    continue
                mid = cell & 1023
                # These passable Magma Hideout floor tiles have a small
                # painted pebble in BG1 at the patrolling grunt's feet.
                if self.volcanic and mid in (0x310, 0x311, 0x312, 0x313) and not cell & 0xc00:
                    continue
                block = tileset(self.paths[mid//512])[1][mid%512]
                tile = block[4 + u//8%2 + 2*(v//8%2)]
                for dx,dy,length in foreground_tile(self.paths, tile):
                    runs.append([i+dx,j+dy,length])
        return runs
