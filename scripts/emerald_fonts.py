"""Build local web fonts from a supplied Emerald checkout. Requires Pillow and fontTools."""
import argparse
import re
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from PIL import Image

from cache import cache


# Emerald uses one 16x16 cell per Latin glyph. Preserve the same pixel grid,
# advances and independent foreground and shadow masks. COLR palette 0 is for
# light windows and 1 is for dark windows. CSS color controls the foreground.
UNIT = 64
BASELINE = 12
FACES = ('normal', 'small', 'short', 'narrow', 'small_narrow')


def character_map(root):
    source = (root / 'charmap.txt').read_text(encoding='utf-8')
    latin = source.split('@ Hiragana')[0]
    codes = {char: int(index, 16) for char, index in
             re.findall(r"^'(.)'\s*=\s*([A-F0-9]{2})$", latin, re.M)}
    codes.pop('$', None)  # string terminator
    names = {
        '↑': 'UP_ARROW', '↓': 'DOWN_ARROW', '←': 'LEFT_ARROW', '→': 'RIGHT_ARROW',
        '−': 'EMOJI_MINUS', '▼': 'EMOJI_TRIANGLE', '▽': 'EMOJI_TRIANGLE_OUTLINE',
        '■': 'EMOJI_SQUARE', '♥': 'EMOJI_HEART', '♪': 'EMOJI_NOTE', '●': 'EMOJI_CIRCLE',
        '⊙': 'CIRCLE_DOT', '_': 'UNDERSCORE', '@': 'EMOJI_AT',
        '|': 'EMOJI_PIPE', '~': 'EMOJI_TILDE', '✕': 'BIG_MULT_X',
    }
    names.update({chr(0x2460 + n): f'CIRCLE_{n + 1}' for n in range(9)})
    for char, name in names.items():
        match = re.search(rf'^{name}\s*=\s*(F9 )?([\dA-F]{{2}})$', source, re.M)
        # CHAR_EXTRA_SYMBOL sets bit 8 in the index, as in src/text.c.
        codes[char] = int(match[2], 16) | (0x100 if match[1] else 0)
    for alias, original in [("'", '’'), ('"', '”'), ('\xa0', ' '), ('‹', '<'), ('›', '>')]:
        codes[alias] = codes[original]
    return codes


def outline(image, index, ink, width, height):
    """Encode an unscaled row of adjacent pixels as one rectangular contour."""
    pen = TTGlyphPen(None)
    x0 = (index % 16) * 16
    y0 = (index // 16) * 16
    for row in range(height):
        top = (BASELINE - row) * UNIT
        start = None
        for x in range(width + 1):
            if x < width and image[x0 + x, y0 + row] == ink:
                if start is None:
                    start = x
            elif start is not None:
                pen.moveTo((start * UNIT, top))
                pen.lineTo((x * UNIT, top))
                pen.lineTo((x * UNIT, top - UNIT))
                pen.lineTo((start * UNIT, top - UNIT))
                pen.closePath()
                start = None
    return pen.glyph()


def build(root, face, codes, target):
    family = 'Emerald ' + face.replace('_', ' ').title()
    sheet = Image.open(root / 'graphics/fonts' / f'latin_{face}.png')
    if sheet.mode != 'P' or sheet.size != (256, 512):
        raise ValueError(f'Unexpected Latin sheet format for {face}')
    source = (root / 'src/fonts.c').read_text()
    table = 'gFont' + face.title().replace('_', '') + 'LatinGlyphWidths'
    match = re.search(rf'{table}\[\]\s*=\s*\{{([^}}]+)}}', source)
    widths = list(map(int, re.findall(r'\d+', match[1])))
    if len(widths) != 512:
        raise ValueError(f'Expected 512 widths in {table}')
    # CopyGlyphToWindow clips both dimensions. Some cells have stray
    # pixels past the advance, notably Narrow's capital S.
    text = (root / 'src/text.c').read_text()
    prefix = table.removesuffix('Widths') + 's'
    height = int(re.search(rf'glyphs = {prefix} .*?gCurGlyph\.height = (\d+);', text, re.S)[1])
    glyphs = {'.notdef': TTGlyphPen(None).glyph()}
    metrics = {'.notdef': (6 * UNIT, 0)}
    layers = {}
    cmap = {}
    pixels = sheet.load()
    for char, index in codes.items():
        name = f'cell{index:03X}'
        if name not in glyphs:
            front = outline(pixels, index, 1, widths[index], height)
            back = outline(pixels, index, 2, widths[index], height)
            if (not front.numberOfContours and index != 0) or not widths[index]:
                continue  # Some narrower fonts omit symbols.
            # Keep a plain monochrome glyph for browsers without color fonts.
            for suffix, glyph in [('', front), ('.ink', front), ('.shade', back)]:
                glyph.recalcBounds(glyphs)
                glyphs[name + suffix] = glyph
                metrics[name + suffix] = (widths[index] * UNIT, glyph.xMin)
            if back.numberOfContours:
                layers[name] = [(name + '.shade', 0), (name + '.ink', 0xFFFF)]
        cmap[ord(char)] = name

    builder = FontBuilder(16 * UNIT, isTTF=True)
    builder.setupGlyphOrder(list(glyphs))
    builder.setupCharacterMap(cmap)
    builder.setupGlyf(glyphs)
    builder.setupHorizontalMetrics(metrics)
    ascent = BASELINE * UNIT
    descent = (BASELINE - 16) * UNIT
    builder.setupHorizontalHeader(ascent=ascent, descent=descent, lineGap=0)
    builder.setupNameTable({'familyName': family, 'styleName': 'Regular', 'fullName': family,
                            'psName': family.replace(' ', '') + '-Regular'})
    builder.setupOS2(sTypoAscender=ascent, sTypoDescender=descent, sTypoLineGap=0,
                     usWinAscent=ascent, usWinDescent=-descent)
    builder.setupPost()
    builder.setupCOLR(layers, version=0)
    shade = sheet.getpalette()[6:9]
    builder.setupCPAL([[tuple(c / 255 for c in rgb) + (1.0,)]
                       for rgb in (shade, (56, 56, 56))], paletteTypes=[1, 2])
    builder.save(target / f'latin_{face}.ttf')
    print(f'{family}: {len(cmap)} characters, {len(layers)} shaded glyphs')


def build_fonts(root):
    target = cache / 'interface'
    target.mkdir(exist_ok=True)
    codes = character_map(root)
    for face in FACES:
        build(root, face, codes, target)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Path to local pokeemerald checkout')
    build_fonts(parser.parse_args().source)
