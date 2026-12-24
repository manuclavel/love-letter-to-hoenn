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
    # Keep the four native selector tabs intact and add an Info tab.
    tabs = Image.new('RGBA', (296, 64))
    for selected in range(4):
        bar = screen(src, 'screen_select_bar_main', highlight=selected-1)
        row = Image.new('RGBA', (296, 16))
        row.paste(bar.crop((0,0,8,16)))
        row.paste(bar.crop((8,0,240,16)), (64,0))
        blank = screen(src, 'screen_select_bar_main', highlight=1 if not selected else -1)
        row.paste(blank.crop((64,0,120,16)), (8,0))
        for x in range(18,54):
            row.paste(blank.crop((72,0,73,16)), (x,0))
        tabs.paste(row, (0,selected*16))
    tabs.save(out / 'tabs.png')
    # WIN_VU_METER and WIN_CRY_WAVE, relative to the 16px selector.
    cry = screen(src, 'cry_screen').crop((0,16,240,160))
    meter = Image.open(src / 'cry_meter.png')
    cry.paste(meter.convert('RGBA'), (144,8))
    bg = Image.open(src / 'cry_screen_bg.png').convert('RGBA')
    for y in range(80,136,8):
        for x in range(0,240,8):
            cry.paste(bg,(x,y))
    # Palette slot 5:13 changes when Emerald starts playback.
    plays = Image.new('RGBA',(48,32))
    for i, color in enumerate(((123,172,0),(148,230,0))):
        button = cry.crop((88,56,136,72))
        for y in range(16):
            for x in range(48):
                r,g,b,a = button.getpixel((x,y))
                if r>200 and g<32 and b>150:button.putpixel((x,y),(*color,a))
        plays.paste(button,(0,i*16))
    plays.save(out / 'play.png')
    needle = Image.open(src / 'cry_meter_needle.png')
    needle.info['transparency']=0
    needle.convert('RGBA').save(out / 'needle.png')
    cry.save(out / 'cry.png')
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
