"""Offline checks after compiling the Pokédex and map. Run from the repository root."""
from collections import Counter
import base64
from io import BytesIO
import json
from pathlib import Path
import re
import sys

from PIL import Image

from atlas_maps import world
from cache import cache
from dex_assets import FILES


root = Path(sys.argv[1]).expanduser() if len(sys.argv) > 1 else Path.home() / 'Downloads/pokeemerald-master'
folder = cache / 'pokedex'
data = json.loads((folder / 'entries.json').read_text())
entries = data['entries']
dex = {e['key']: e for e in entries}

# Compare to the source enums independently of the species and encounter exporters.
constants = (root / 'include/constants/pokedex.h').read_text()
for region, field, count in [('NATIONAL', 'id', 386), ('HOENN', 'hoenn', 202)]:
    enum = constants.split(f'{region}_DEX_NONE,')[1].split(f'{region}_DEX_DEOXYS,')[0]
    keys = re.findall(rf'{region}_DEX_(\w+),', enum) + ['DEOXYS']
    assert len(keys) == count == sum(e[field] is not None for e in entries)
    assert [dex[key][field] for key in keys] == list(range(1, count + 1)), region
assert len(entries) == len(dex) == 386
assert [e['id'] for e in entries] == list(range(1, 387))
for e in entries:
    assert len(e['description'].splitlines()) == 4 and e['category'] and e['types'], e['key']
    assert min(e[k] for k in ('height', 'weight', 'pokemonScale', 'trainerScale')) > 0, e['key']
    assert e['areas'], e['key']
    sound = root / 'sound/direct_sound_samples/cries' / (e['key'].lower()+'.wav')
    filename, start, end = e['cry']
    assert filename in FILES and 0 <= start < end
    assert (folder / filename).read_bytes()[start:end] == sound.read_bytes()

for name in FILES:
    if name.endswith('.png'):
        with Image.open(folder / name) as image:
            image.verify()
for sheet, size in [('fronts', 64), ('icons', 32), ('footprints', 16)]:
    with Image.open(folder / f'{sheet}.png') as image:
        assert image.size == (size * 16, size * 25)
        alpha = image.getchannel('A')
        for i, e in enumerate(entries):
            x, y = i % 16 * size, i // 16 * size
            visible = alpha.crop((x, y, x + size, y + size)).getbbox() is not None
            # Emerald intentionally leaves many aquatic or airborne footprints blank.
            assert visible == (sheet != 'footprints' or e['hasFootprint']), (sheet, e['key'])
assert len(data['glow']) == 256 and 0 <= min(data['glow']) <= max(data['glow']) < 48

# Resolve the same destinations as the map, including the landmarks in custom terrain.
files = {a['file'] for a in world['areas'] + world['extra'] if not a.get('sourceOnly')}
aliases = dict(AbandonedShip='AbandonedShip_Deck', BirthIsland='BirthIsland_Exterior',
               DayCare='Route117', MewForest='FarawayIsland_Interior', MirageIsland='Route130',
               MtPyre='MtPyre-Peak(2)', Route111Desert='Route111', SkyPillar='SkyPillar(Exterior)',
               SouthernIsland='SouthernIsland-1')
wild, totals = set(), Counter()
links = 0
for key, e in dex.items():
    for row in e['areas']:
        target = row['target']
        if target is not None:
            assert aliases.get(target, target) in files, (key, target)
            links += 1
        if 'related' in row:
            assert 1 <= row['related'] <= 386 and e['id'] != row['related'], (key, row)
        for x, y in row.get('cells', []):
            assert 0 <= x < 28 and 0 <= y < 15, (key, x, y)
        if 'chance' in row:
            assert target and row['cells'] and row['level'] and row['chance'].endswith('%'), key
            # Conditional Feebas checks take place before the normal rod roll.
            if key != 'FEEBAS':
                wild.add(key)
                totals[row['place'], row['method']] += int(row['chance'][:-1])
assert len(totals) == 304 and set(totals.values()) == {100}, {k: v for k, v in totals.items() if v != 100}
groups = json.loads((root / 'src/data/wild_encounters.json').read_text())['wild_encounter_groups']
ordinary = next(group for group in groups if group['label'] == 'gWildMonHeaders')
keys = {slot['species'].removeprefix('SPECIES_') for table in ordinary['encounters']
        if 'UNUSED' not in table['map']
        if table['map'] != 'MAP_ALTERING_CAVE' or table['base_label'] == 'gAlteringCave1'
        for field in ordinary['fields'] if table.get(field['type'], {}).get('encounter_rate')
        for slot in table[field['type']]['mons']}
assert len(keys) == 132 and keys == wild, keys ^ wild

# Check the actual clickable titles, including scripted Pokémon and the eon pair.
actors = json.loads((cache / 'animations/actors.json').read_text())
objects = json.loads((cache / 'sprites/objects.json').read_text())
by_name = {e['name']: e for e in entries}
assert len(by_name) == 386
for group in [*objects.values(), actors['eon']['objects']]:
    for actor in group:
        if actor['kind'] == 'pokemon':
            assert actor['title'] in by_name, actor['title']
for area, group in actors['wildlife']['maps'].items():
    for actor in group:
        title = actor['title']
        assert title in by_name and title in actors['wildlife']['sheets'], title
        assert any(aliases.get(r['target'], r['target']) == area and 'chance' in r
                   for r in by_name[title]['areas']), (area, title)


def expect(key, method, **values):
    assert any(r['method'] == method and values.items() <= r.items() for r in dex[key]['areas']), (key, method)


expect('RALTS', 'Grass', target='Route102', level='4', chance='4%')
expect('MAGIKARP', 'Old Rod', target='Route103', chance='70%')
expect('MAGIKARP', 'Good Rod', target='Route103', chance='60%')
expect('BAGON', 'Walking', target='MeteorFalls_B1F_2R', place='Meteor Falls · B1F room 2', level='25, 30, 35')
expect('FEEBAS', 'Any rod', target='Route119', chance='50%')
expect('MILOTIC', 'Evolution', related=349)
expect('WYNAUT', 'Grass', target='MirageIsland', special=True)
expect('RAYQUAZA', 'Static encounter', target='SkyPillar', special=True, level='70')
expect('LATIOS', 'Roaming', target=None, special=True)
expect('DEOXYS', 'Event', target='BirthIsland', special=True)
print(f'Verified {len(dex)} species, {len(totals)} wild distributions and {links} map links.')


# Summary pages use National IDs, including forms with Emerald-specific stats.
guides = {e['id']: e['guide'] for e in entries}
assert set(guides) == set(range(1, 387))
assert len(data['moves']) == 354
assert len(guides[133]['evolution']) == 5
assert guides[386]['stats'] == [50, 95, 90, 95, 90, 180]
assert sum(len(g['evolution']) for g in guides.values()) == 184
for number, g in guides.items():
    assert len(g['stats']) == 6 and all(0 < n <= 255 for n in g['stats']), number
    assert g['groups'] and g['abilities'] and g['level'], number
    assert all(target in guides for _, _, target in g['evolution']), number
    moves = [m for _, m in g['level'] + g['machines']] + g['tutors']
    assert all(m in data['moves'] for m in moves), number
    with Image.open(BytesIO(base64.b64decode(g['shiny'].split(',')[1]))) as sprite:
        assert sprite.size == (64, 64), number
        sprite.verify()
print('Verified all Summary entries, shiny sprites, move references and evolution links.')
