"""Compile UI graphics from the supplied Emerald game files for the web Pokédex."""
from pathlib import Path
import re
import struct
from PIL import Image


def palette(path):
    header, version, count, *colors = path.read_text().splitlines()
    assert header == 'JASC-PAL' and int(count) == len(colors)
    return [int(channel) for color in colors for channel in color.split()]


def screen(directory, layout, sheet='menu', pal='bg_national', highlight=None):
    """Decode 32-column GBA tilemaps with palette banks and tile flips."""
    source = Image.open(directory / (sheet + '.png'))
    colors = palette(directory / (pal + '.pal'))
    data = (directory / (layout + '.bin')).read_bytes()
    result = Image.new('RGBA', (240, len(data) // 8))
    for index, (tile,) in enumerate(struct.iter_unpack('<H', data)):
        col, row = index % 32, index // 32
        if col >= 30:
            continue
        x = (tile & 1023) % (source.width // 8) * 8
        y = (tile & 1023) // (source.width // 8) * 8
        assert y < source.height
        part = source.crop((x, y, x + 8, y + 8))
        bank = tile >> 12
        if highlight is not None and row < 2 and 1 <= col < 29:
            bank = 2 if (col - 1) // 7 == highlight else 4
        if sheet == 'region_map':
            part.putpalette([0] * (7 * 48) + colors)
        else:
            start = bank * 48
            part.putpalette(colors[start:start + 48])
            part.info['transparency'] = 0
        if tile & 1024:
            part = part.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        if tile & 2048:
            part = part.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        result.paste(part.convert('RGBA'), (col * 8, row * 8))
    return result

def glow_table(root):
    # The C lookup includes combined edges and corners. Retain all pixel details.
    code = (root / 'src/data/pokedex_area_glow.h').read_text()
    names = re.findall(r'^    (GLOW_TILE_\w+)', code.split('};')[0], re.M)
    flags = {'0': 0}
    source = (root / 'src/pokedex_area_screen.c').read_text()
    for flag, bit in re.findall(r'#define (GLOW_(?:EDGE|CORNER)_\w+)\s+\(1 << (\d)\)', source):
        flags[flag] = 1 << int(bit)
    mapping = [None] * 256
    for expr, name in re.findall(r'\[([A-Z_0-9 |]+)\] = (GLOW_TILE_\w+)', code):
        mapping[sum(flags[token.strip()] for token in expr.split('|'))] = names.index(name)
    assert None not in mapping and names.index('GLOW_TILE_FULL') == 16
    return mapping


def graphics(root, out):
    src = root / 'graphics/pokedex'
    for name in ('info', 'size'):
        # The first sixteen pixels are covered by the native tab strip.
        screen(src, name + '_screen').crop((0, 16, 240, 160)).save(out / (name + '.png'))
    # The original BG3 and area highlights are both moved down one tile.
    screen(src, 'region_map', 'region_map', 'region_map').crop((0, 8, 240, 152)).save(out / 'region.png')
    catalog = screen(src, 'list')
    catalog.crop((8, 8, 128, 16)).save(out / 'title.png')
    # The list moves behind this 16px centered selection band on BG3.
    screen(src, 'list_underlay').crop((134, 72, 230, 88)).save(out / 'selection.png')
    # Adapt Emerald's main screen selector for web navigation. Replace Cry
    # with a blank tab for the Info text and put it first.
    tabs = Image.new('RGBA', (240, 48))
    for selected, active in enumerate((1, 0, 2)):
        bar = screen(src, 'screen_select_bar_main', highlight=active)
        row = bar.crop((0, 0, 240, 16))
        row.paste(bar.crop((8, 0, 64, 16)), (64, 0))
        row.paste(bar.crop((64, 0, 120, 16)), (8, 0))
        for x in range(18, 54):
            row.paste(bar.crop((72, 0, 73, 16)), (x, 0))
        tabs.paste(row, (0, selected * 16))
    tabs.save(out / 'tabs.png')
    for name in ('area_marker', 'area_glow', 'area_unknown'):
        picture = Image.open(src / (name + '.png'))
        picture.info['transparency'] = 0
        picture = picture.convert('RGBA')
        if name == 'area_unknown':
            message = Image.new('RGBA', (96, 32))
            for i in range(3):
                message.paste(picture.crop((0, i*32, 32, i*32+32)), (i*32, 0))
            picture = message
        picture.save(out / (name + '.png'))
    return glow_table(root)
