"""Compile Emerald's catchable wild tables and Pokédex Area map coordinates.

Run from the atlas root. Slots are conditional on getting a normal encounter
using the specified method, not the chance per step, cast or smashed rock.
"""
from collections import defaultdict
from functools import lru_cache
import json
import re

from atlas_maps import maps, world


# Atlas destinations for interiors, named explicitly so a click never implies
# that an interior Pokémon is catchable outside. Cross-checked with warp_events.
ENTRANCES = {
    'ABANDONED_SHIP': 'AbandonedShip',
    'ALTERING_CAVE': 'Route103',
    'ARTISAN_CAVE': 'BattleFrontier',
    'CAVE_OF_ORIGIN': 'SootopolisCity',
    'DESERT_UNDERPASS': 'Route114',
    'FIERY_PATH': 'Route112',
    'GRANITE_CAVE': 'GraniteCave_1F',
    'MAGMA_HIDEOUT': 'JaggedPass',
    'METEOR_FALLS': 'MeteorFalls_1F_1R',
    'MIRAGE_TOWER': 'Route111Desert',
    'MT_PYRE': 'MtPyre-Peak(1)',
    'NEW_MAUVILLE': 'Route110',
    'RUSTURF_TUNNEL': 'Route116',
    'SEAFLOOR_CAVERN': 'Route128',
    'SHOAL_CAVE': 'ShoalCave_LowTideEntranceRoom',
    'SKY_PILLAR': 'SkyPillar',
    'VICTORY_ROAD': 'EverGrandeCity',
}
NAMES = {a['file']: a['name'] for a in world['areas'] + world['extra']}
NAMES.update(AbandonedShip='Abandoned Ship deck', Route111Desert='Route 111 desert',
             SkyPillar='Sky Pillar exterior', MirageIsland='Mirage Island', MtPyre='Mt. Pyre summit')
ALIASES = {'SkyPillar': 'SkyPillar_Outside', 'MtPyre': 'MtPyre_Summit',
           'AbandonedShip': 'AbandonedShip_Deck', 'MirageIsland': 'Route130',
           'Route111Desert': 'Route111', 'SouthernIsland': 'SouthernIsland_Exterior',
           'MewForest': 'FarawayIsland_Interior', 'Sootopolis': 'SootopolisCity',
           'DayCare': 'Route117', 'MtChimney': 'MtChimney'}


@lru_cache(None)
def _geography(root):
    # The layout is not a set of rectangles. Route 114 bends and Route 126
    # wraps around Sootopolis. Use the same cell lookup as GetRegionMapSecIdAt.
    folder = root/'src/data/region_map'
    layout = re.findall(r'\bMAPSEC_\w+', (folder/'region_map_layout.h').read_text())
    if len(layout) != 28 * 15:
        raise ValueError('Unexpected Emerald region grid')
    positions = defaultdict(list)
    for i, section in enumerate(layout):
        if section != 'MAPSEC_NONE':
            positions[section].append([i % 28, i // 28])

    sections = json.loads((folder/'region_map_sections.json').read_text())['map_sections']
    labels = {}
    for entry in sections:
        key = entry['id']
        labels[key] = entry.get('name', '').title().replace(' Of ', ' of ')
        # Dungeons and landmarks use gRegionMapEntries instead of route glow.
        # Off-map islands have no coordinates and must not get a fabricated pin.
        if key not in positions and 'x' in entry:
            positions[key] = [[entry['x'], entry['y']]]
    groups = json.loads((root/'data/maps/map_groups.json').read_text())
    towns = set(groups['gMapGroup_TownsAndRoutes'])
    places = {}
    for group in ('gMapGroup_TownsAndRoutes', 'gMapGroup_Dungeons', 'gMapGroup_SpecialArea'):
        for name in groups[group]:
            data = json.loads((root/'data/maps'/name/'map.json').read_text())
            section = data['region_map_section']
            # CorrectSpecialMapSecId maps underwater encounters to the surface.
            if name in towns and name.startswith('Underwater_Route'):
                section = section.replace('MAPSEC_UNDERWATER_', 'MAPSEC_ROUTE_')
            places[name] = places[data['id']] = (name, section)
    for target, parts in maps.items():
        name = parts[0][0]
        if name in places:
            places[target] = places[name]
    for target, name in ALIASES.items():
        places[target] = places[name]
    return positions, labels, places, towns


def cells(root, section):
    """Return pairs on Emerald's 28 × 15 grid for a section, map ID or atlas file."""
    positions, _, places, _ = _geography(root)
    if section in places:
        section = places[section][1]
    if section in ('MAPSEC_UNDERWATER_124', 'MAPSEC_UNDERWATER_126'):
        section = section.replace('MAPSEC_UNDERWATER_', 'MAPSEC_ROUTE_')
    return positions.get(section, [])


def _room(name):
    """Preserve subareas, including rooms which share the same floor."""
    if '_' not in name:
        return ''
    room = name.split('_', 1)[1]
    if room.startswith('LowTide'):
        room = room[len('LowTide'):]
    room = re.sub(r'^Rooms_B1F$', 'B1F rooms', room)
    room = re.sub(r'_(\d+)R$', r' room \1', room)
    room = re.sub(r'(?<=[a-z])(?=[A-Z0-9])', ' ', room)
    return room.replace('Stevens', 'Steven’s')


def _habitat(root, name, section, field, target):
    _, labels, _, towns = _geography(root)
    marker = name not in towns
    land = field == 'land_mons'
    water = field == 'water_mons'
    rod = field == 'fishing_mons'
    method = {'water_mons': 'Surf', 'rock_smash_mons': 'Rock Smash',
              'land_mons': 'Grass', 'fishing_mons': 'Fishing'}[field]
    if land and marker and not (name.startswith('SafariZone_') or name in (
            'PetalburgWoods', 'JaggedPass', 'MtPyre_Exterior', 'MtPyre_Summit')):
        method = 'Walking'
    place = labels[section]
    detail = _room(name)
    if detail:
        place += ' · ' + detail
    note = ''
    hidden = name == 'Route130' and land
    if hidden:
        target, place = 'MirageIsland', 'Mirage Island · Route 130'
        note = 'Grass appears only when Mirage Island is present. Emerald hides this habitat.'
    elif name == 'Route111' and land:
        target, place, method = 'Route111Desert', 'Route 111 · Desert', 'Deep sand'
        note = 'Requires the Go-Goggles.'
    elif name.startswith('Underwater_'):
        place, method = labels[section] + ' · Underwater', 'Dive'
        note = 'Search the seaweed underwater.'
    elif name.startswith('ShoalCave_'):
        if water or rod:
            note = 'High tide only.'
            target = 'ShoalCave_HighTideInnerRoom' if name.endswith('InnerRoom') else 'ShoalCave_HighTideEntranceRoom'
        elif name.endswith(('StairsRoom', 'LowerRoom', 'IceRoom')):
            note = 'Low tide only.'
    elif name in ('SafariZone_Northeast', 'SafariZone_Southeast', 'AlteringCave',
                  'MeteorFalls_StevensCave', 'ArtisanCave_1F', 'ArtisanCave_B1F'):
        note = 'After entering the Hall of Fame.'
    elif name == 'DesertUnderpass':
        note = 'After the Hall of Fame, through the Fossil Maniac’s house.'
    elif name == 'MeteorFalls_B1F_2R':
        note = 'Use Surf and Waterfall to reach this room.'
    elif name == 'SafariZone_North':
        note = 'Take the Acro Bike.'
    elif name == 'SafariZone_Northwest':
        note = 'Take the Mach Bike.'
    elif name == 'SeafloorCavern_Entrance':
        note = 'Dive on Route 128 to enter.'
    elif name == 'NewMauville_Inside':
        note = 'The Basement Key opens the door.'
    elif name.startswith('MirageTower_'):
        note = 'Only while the tower stands in the desert.'
    elif name == 'Route119' and rod:
        note = 'Normal fishing odds, outside Feebas spots.'
    elif name == 'SootopolisCity' and water:
        note = 'Encounters pause during the clash of Groudon and Kyogre.'

    row = dict(place=place, method=method, cells=cells(root, section), special=hidden)
    if marker:
        row['marker'] = True
    if note:
        row['note'] = note
    if not target:
        # Keep the original dungeon as the Area marker, even if the full
        # atlas can show only the entrance or surface.
        if name.startswith('Underwater_'):
            target = name.partition('_')[2]
        else:
            target = ENTRANCES[section[len('MAPSEC_'):]]
        row['via'] = NAMES[target]
    if not row['cells'] or target not in NAMES:
        raise ValueError(f'Unresolved wild encounter on {name}')
    row['target'] = target
    return row


def _levels(values):
    # Bagon, for example, occurs at 25, 30 and 35 rather than all of 25–35.
    result = []
    ordered = sorted(values)
    start = end = ordered[0]
    for level in ordered[1:]:
        if level != end + 1:
            result.append(str(start) if start == end else f'{start}–{end}')
            start = level
        end = level
    result.append(str(start) if start == end else f'{start}–{end}')
    return ', '.join(result)


def _encounters(field, table, row):
    mons, odds = table['mons'], field['encounter_rates']
    if len(mons) != len(odds):
        raise ValueError(f'Wrong slot count in {row["place"]}')
    # Fishing is three independent distributions. The species odds are
    # the sum of its slots for a single method, even at different levels.
    for rod, indices in field.get('groups', {'': range(len(odds))}).items():
        if sum(odds[i] for i in indices) != 100:
            raise ValueError(f'Invalid slot distribution in {row["place"]}')
        levels, chances = defaultdict(set), defaultdict(int)
        for i in indices:
            slot = mons[i]
            key = slot['species'][len('SPECIES_'):]
            low, high = sorted((slot['min_level'], slot['max_level']))
            levels[key].update(range(low, high+1))
            chances[key] += odds[i]
        for key in levels:
            method = rod.replace('_', ' ').title() if rod else row['method']
            yield key, dict(row, method=method, level=_levels(levels[key]), chance=f'{chances[key]}%')


def wild(root):
    """Return the normal Emerald encounter catalogue, keyed by species."""
    _, _, places, _ = _geography(root)
    atlas = {name: target for target, parts in maps.items() for name, _, _ in parts}
    atlas['MtPyre_Summit'] = 'MtPyre'
    groups = json.loads((root/'src/data/wild_encounters.json').read_text())['wild_encounter_groups']
    # Battle Pike and Battle Pyramid encounters aren't catchable.
    data = next(g for g in groups if g['label'] == 'gWildMonHeaders')
    result = defaultdict(list)
    for table in data['encounters']:
        name, section = places[table['map']]
        if 'UnusedRubySapphire' in name:
            continue
        # src/wild_encounter.c adds VAR_ALTERING_CAVE_WILD_SET to this
        # header index. Only the default set applies without a Mystery Gift.
        if name == 'AlteringCave' and table['base_label'] != 'gAlteringCave1':
            continue
        for field in data['fields']:
            kind = field['type']
            if kind not in table or not table[kind]['encounter_rate']:
                continue
            row = _habitat(root, name, section, kind, atlas.get(name))
            for key, entry in _encounters(field, table[kind], row):
                result[key].append(entry)

    # FindMapsWithMon adds Feebas directly. FishingWildEncounter checks
    # these spots before selecting the normal encounter for any rod.
    code = (root/'src/wild_encounter.c').read_text()
    low, high = re.search(r'sWildFeebas\s*=\s*\{(\d+),\s*(\d+),\s*SPECIES_FEEBAS', code).groups()
    result['FEEBAS'].append(dict(place='Route 119', target='Route119', method='Any rod',
                                level=f'{low}–{high}', chance='50%', special=False,
                                cells=cells(root, 'Route119'),
                                note='Only at the six fishing spots chosen by your save.'))
    # Keep rods together at a location, in source order. The headers themselves
    # are not geographic (underwater routes, for instance, are in reverse).
    for rows in result.values():
        rows.sort(key=lambda row: (not row['place'].startswith('Route '), row['place']))
    return dict(result)
