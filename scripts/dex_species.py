"""Read the supplied Emerald National Pokédex and pack its original indexed artwork."""
from pathlib import Path
import re

from PIL import Image


def _order(source, region):
    # Both enums contain entries after the last real number, including unused Unown.
    last = re.search(rf'#define\s+{region}_DEX_COUNT\s+{region}_DEX_(\w+)', source)[1]
    ids = re.findall(rf'^\s*{region}_DEX_(\w+),', source, re.M)
    return ids[1:ids.index(last) + 1]  # 0 is NONE


def _entries(root):
    data = root / 'src/data'
    constants = (root / 'include/constants/pokedex.h').read_text()
    national = _order(constants, 'NATIONAL')
    hoenn = {key: i for i, key in enumerate(_order(constants, 'HOENN'), 1)}
    if len(set(national)) != 386 or len(hoenn) != 202 or not hoenn.keys() <= set(national):
        raise ValueError('Expected Emerald National and Hoenn Pokédex orders')

    names = dict(re.findall(r'\[SPECIES_(\w+)\]\s*=\s*_\("([^"]+)"\)',
                            (data / 'text/species_names.h').read_text()))
    descriptions = {
        label: ''.join(re.findall(r'"([^"]+)"', lines)).replace('\\n', '\n')
        for label, lines in re.findall(
            r'const u8 (\w+)\[\] = _\(\s*((?:"[^"]+"\s*)+)\);',
            (data / 'pokemon/pokedex_text.h').read_text())
    }
    types = {
        key: list(dict.fromkeys([a.title(), b.title()]))
        for key, a, b in re.findall(
            r'\[SPECIES_(\w+)\]\s*=\s*\{[^\[]*?\.types\s*=\s*\{\s*TYPE_(\w+),\s*TYPE_(\w+)\s*\}',
            (data / 'pokemon/species_info.h').read_text())
    }
    bodies = dict(re.findall(r'\[NATIONAL_DEX_(\w+)\]\s*=\s*\{([^}]+)\}',
                             (data / 'pokemon/pokedex_entries.h').read_text()))
    for number, key in enumerate(national, 1):
        block = bodies[key]
        fields = {k: int(v) for k, v in re.findall(r'\.(\w+)\s*=\s*(-?\d+),', block)}
        category = re.search(r'\.categoryName\s*=\s*_\("([^"]+)"\)', block)[1]
        text = descriptions[re.search(r'\.description\s*=\s*(\w+),', block)[1]]
        # Preserve the source's four lines, punctuation and inline capitalization.
        yield dict(id=number, key=key, name=names[key].title().replace("'D", "'d"),
                   hoenn=hoenn.get(key), category=category if category == 'DNA' else category.title(),
                   description=text, types=types[key],
                   height=fields['height'] / 10, weight=fields['weight'] / 10,
                   pokemonScale=fields['pokemonScale'], pokemonOffset=fields['pokemonOffset'],
                   trainerScale=fields['trainerScale'], trainerOffset=fields['trainerOffset'])


def _palette(path):
    colors = [int(c) for line in path.read_text().splitlines()[3:] for c in line.split()]
    if len(colors) != 48:
        raise ValueError(f'Expected a 16-color palette in {path}')
    return colors


def _frame(path, size, index=0):
    with Image.open(path) as image:
        if image.mode != 'P' or image.width != size or image.height < (index + 1) * size:
            raise ValueError(f'Unexpected image format or frame size in {path}')
        return image.crop((0, index * size, size, (index + 1) * size))


def _colored(image, colors):
    image.putpalette(colors)
    image.info['transparency'] = 0
    return image.convert('RGBA')


def _spinda(root, image):
    # Emerald stores the first seen individual's personality. Choose 0x88888888
    # for the atlas so each spot uses its original center without any displacement.
    source = (root / 'src/pokemon.c').read_text()
    spots = re.findall(r'\.x =\s*(\d+), \.y =\s*(\d+), \.image = INCGFX_U16\("([^"]+)"', source)
    if len(spots) != 4:
        raise ValueError('Expected four Spinda spot masks')
    for x, y, path in spots:
        mask = _frame(root / path, 16)
        for i in range(16):
            for j in range(16):
                p = (int(x) + i, int(y) + j)
                value = image.getpixel(p)
                if mask.getpixel((i, j)) and 1 <= value <= 3:
                    image.putpixel(p, value + 4)


def species(root: Path, out: Path) -> list:
    """Return records in National order and write transparent sheets, 16 cells per row."""
    root, out = Path(root), Path(out)
    pokemon = root / 'graphics/pokemon'
    trainers = root / 'graphics/trainers'
    entries = list(_entries(root))
    icon_banks = dict(re.findall(r'\[SPECIES_(\w+)\]\s*=\s*(\d+),',
                                 (root / 'src/pokemon_icon.c').read_text()))
    palettes = [_palette(pokemon / f'icon_palettes/icon_palette_{i}.pal') for i in range(3)]
    # DrawFootprint expands each set bit to color 2 of the message box palette.
    with Image.open(root / 'graphics/text_window/message_box.png') as window:
        footprint_colors = [0, 0, 0] + window.getpalette()[6:9]
    sheets = {name: Image.new('RGBA', (16 * size, ((len(entries) + 15) // 16) * size))
              for name, size in [('fronts', 64), ('icons', 32), ('footprints', 16)]}
    for i, entry in enumerate(entries):
        key = entry['key']
        folder = pokemon / key.lower()
        # First-seen Unown A, normal-weather Castform, Speed Forme Deoxys.
        art = {'UNOWN': folder / 'a', 'CASTFORM': folder / 'normal'}.get(key, folder)
        colors = _palette((art if key == 'CASTFORM' else folder) / 'normal.pal')
        # The Pokédex uses gMonFrontPicTable, not the unused still front pictures.
        # LoadSpecialPokePic copies the second Deoxys frame over the first.
        front = _frame(art / 'anim_front.png', 64, 1 if key == 'DEOXYS' else 0)
        if key == 'SPINDA':
            _spinda(root, front)
        icon_folder = art if key == 'UNOWN' else folder
        icon = _frame(icon_folder / ('icon_speed.png' if key == 'DEOXYS' else 'icon.png'), 32)
        footprint = _frame(folder / 'footprint.png', 16)
        entry['hasFootprint'] = footprint.getbbox() is not None
        for name, image, palette in [('fronts', front, colors),
                                     ('icons', icon, palettes[int(icon_banks[key])]),
                                     ('footprints', footprint, footprint_colors)]:
            if name != 'footprints' and not image.getbbox():
                raise ValueError(f'Missing {name} art for {key}')
            sheets[name].paste(_colored(image, palette), (i % 16 * image.width, i // 16 * image.height))

    out.mkdir(parents=True, exist_ok=True)
    for name, sheet in sheets.items():
        sheet.save(out / f'{name}.png')
    for name in ('may', 'brendan'):
        picture = _frame(trainers / f'front_pics/{name}.png', 64)
        _colored(picture, _palette(trainers / f'palettes/{name}.pal')).save(out / f'{name}.png')
    return entries
