"""Build the Emerald Pokédex acquisition notes that are not regular habitat slots.

Scripts and tables supply species, maps, levels and evolution conditions. The
short notes explain the trigger, including when a link leads to an exterior.
None of these metadata rows creates extra wild spawns on the atlas.
"""
from functools import lru_cache
import json
from pathlib import Path
import re


def _evolution_note(method, param, name, friendship, hours):
    if method in ('ITEM', 'TRADE_ITEM'):
        item = {'KINGS_ROCK': "King's Rock", 'UP_GRADE': 'Up-Grade'}.get(param, param.replace('_', ' ').title())
        if method == 'TRADE_ITEM':
            return f'Trade {name} holding {item}.'
        return f'Use a {item} on {name}.'
    if method == 'TRADE':
        return f'Trade {name} with another player.'
    if method.startswith('FRIENDSHIP'):
        time = ''
        if method != 'FRIENDSHIP':
            start = hours[method.split('_')[-1]]
            time = f' between {start:02}:00 and {start+11:02}:59'
        return f'Level up {name}{time} with at least {friendship} friendship.'
    if method == 'BEAUTY':
        return f'Level up {name} with at least {param} Beauty.'
    if method.startswith('LEVEL_ATK_'):
        relation = {'LEVEL_ATK_GT_DEF': 'higher than', 'LEVEL_ATK_LT_DEF': 'lower than',
                    'LEVEL_ATK_EQ_DEF': 'equal to'}[method]
        return f'Raise {name} to Lv. {param} or higher with Attack {relation} Defense.'
    if method in ('LEVEL_SILCOON', 'LEVEL_CASCOON'):
        return f'Raise {name} to Lv. {param}. Its hidden personality determines which cocoon it becomes.'
    if method == 'LEVEL_SHEDINJA':
        # Emerald checks the free party slot in src/evolution_scene.c. In
        # this game a spare Poké Ball is not needed.
        return f'Leave a party slot free when {name} evolves into Ninjask at Lv. {param} or higher.'
    if method in ('LEVEL', 'LEVEL_NINJASK'):
        return f'Raise {name} to Lv. {param}.'
    raise ValueError(f'Unrecognised evolution {method} for {name}')


def _evolutions(root, dex):
    table = (root/'src/data/pokemon/evolution.h').read_text()
    rules = (root/'src/pokemon.c').read_text()
    friendship = int(re.search(r'#define FRIENDSHIP_EVO_THRESHOLD\s+(\d+)', rules)[1])
    hours = {k:int(h) for k,h in re.findall(r'#define (DAY|NIGHT)_EVO_HOUR_BEGIN\s+(\d+)', rules)}
    # Keep one record for each branch of Eevee, Tyrogue, Wurmple, etc.
    parents = {}
    for source, block in re.findall(r'\[SPECIES_(\w+)\]\s*=\s*\{(.*?)\},\s*(?=\[|};)', table, re.S):
        for method, param, dest in re.findall(r'\{EVO_(\w+),\s*(?:ITEM_)?(\w+),\s*SPECIES_(\w+)\}', block):
            note = _evolution_note(method, param, dex[source]['name'], friendship, hours)
            if dest in parents:
                raise ValueError(f'Unexpected duplicate evolution into {dest}')
            parents[dest] = (source, note)
    if len(parents) != table.count('{EVO_') or not parents:
        raise ValueError('Could not read the entire Emerald evolution table')
    return parents


def acquisition(root: Path, species: list, wild: dict) -> dict:
    dex = {s['key']:s for s in species}
    rows = {key:[] for key in dex}
    parents = _evolutions(root, dex)

    @lru_cache(None)
    def script(folder):
        return (root/'data/maps'/folder/'scripts.inc').read_text()

    @lru_cache(None)
    def section(folder):
        return json.loads((root/'data/maps'/folder/'map.json').read_text())['region_map_section'][7:]

    def add(key, place, target, method, note, *, special=True, related=None, folder=None,
            via=None, level=None):
        d = dict(place=place, target=target, method=method, note=note, special=special)
        if folder:
            d['section'] = section(folder)
        if related:
            d['related'] = dex[related]['id']
        if level:
            d['level'] = str(level)
        if via:
            d['via'] = via
        rows[key].append(d)

    def event(folder, place, target, method, note, via=None, keys=None):
        # setwildbattle occurs several times for the identical trap balls.
        # Deduplicate only *within* the same location.
        found = dict(re.findall(r'^\s*(?:setwildbattle|seteventmon|givemon|giveegg)\s+SPECIES_(\w+)(?:,\s*(\d+))?',
                                script(folder), re.M))
        if not found or (keys is not None and not set(keys).issubset(found)):
            raise ValueError(f'No matching scripted encounter in {folder}')
        for key in keys or found:
            add(key, place, target, method, note, folder=folder, via=via, level=found[key])

    # The rescue battle, not the lab, is where the first partner is chosen.
    choice = (root/'src/starter_choose.c').read_text().split('sStarterMon[STARTER_MON_COUNT] =', 1)[1].split('};', 1)[0]
    level = re.search(r'ScriptGiveMon\(starterMon,\s*(\d+)', (root/'src/battle_setup.c').read_text())[1]
    for key in re.findall(r'SPECIES_(\w+)', choice):
        add(key, 'Route 101', 'Route101', 'Starter', "Pick one of the three Poké Balls in Professor Birch’s bag.",
            folder='Route101', level=level)
    event('LittlerootTown_ProfessorBirchsLab', "Professor Birch’s Lab", 'LittlerootTown', 'Gift',
          'Complete the first 200 Hoenn entries, then choose one Johto starter.', 'Littleroot Town')
    event('LavaridgeTown', 'Lavaridge Town', 'LavaridgeTown', 'Gift Egg',
          'Talk to the woman near the hot springs with an open party slot.')
    event('MossdeepCity_StevensHouse', "Steven’s house", 'MossdeepCity', 'Gift',
          'Pick up the Poké Ball after entering the Hall of Fame.', 'Mossdeep City')
    event('Route119_WeatherInstitute_2F', 'Weather Institute · 2F', 'Route119', 'Gift',
          'Rescue the researchers from Team Aqua.', 'Route 119')
    for key, fossil in (('LILEEP', 'Root Fossil'), ('ANORITH', 'Claw Fossil')):
        event('RustboroCity_DevonCorp_2F', 'Devon Corporation · 2F', 'RustboroCity', 'Revival',
              f'Give the scientist the {fossil}, then return for the revived Pokémon.', 'Rustboro City', [key])
        add(key, 'Mirage Tower · 4F', 'Route111Desert', 'Fossil',
            f'Choose the {fossil} before the tower collapses.', folder='MirageTower_4F', via='Route 111')
        add(key, 'Desert Underpass', 'Route114', 'Fossil',
            'After the Hall of Fame, recover the fossil left behind in Mirage Tower.',
            folder='DesertUnderpass', via='Route 114')

    # Name the requested partner and make its own entry reachable.
    trades = (root/'src/data/trade.h').read_text()
    for folder, place, target in [
        ('RustboroCity_House1', 'Rustboro City', 'RustboroCity'),
        ('FortreeCity_House1', 'Fortree City', 'FortreeCity'),
        ('PacifidlogTown_House3', 'Pacifidlog Town', 'PacifidlogTown'),
        ('BattleFrontier_Lounge6', 'Battle Frontier', 'BattleFrontier'),
    ]:
        trade = re.search(r'INGAME_TRADE_\w+', script(folder))[0]
        block = trades.split(f'[{trade}] =', 1)[1].split('\n    }', 1)[0]
        key = re.search(r'\.species = SPECIES_(\w+)', block)[1]
        offer = re.search(r'\.requestedSpecies = SPECIES_(\w+)', block)[1]
        add(key, place, target, 'In-game trade', f'Trade a {dex[offer]["name"]} with the resident here.',
            folder=folder, related=offer)

    # These are the baby forms whose breeding is relevant to Emerald.
    # A traded adult can also be used. The incense rule comes from
    # AlterEggSpeciesWithIncenseItem in src/daycare.c.
    babies = {
        'PICHU': 'PIKACHU', 'IGGLYBUFF': 'JIGGLYPUFF', 'AZURILL': 'MARILL',
        'WYNAUT': 'WOBBUFFET', 'CLEFFA': 'CLEFAIRY', 'SMOOCHUM': 'JYNX',
        'ELEKID': 'ELECTABUZZ', 'MAGBY': 'MAGMAR', 'TOGEPI': 'TOGETIC',
        'TYROGUE': 'HITMONLEE'
    }
    daycare = (root/'src/daycare.c').read_text()
    incense = dict(re.findall(r'\*species == SPECIES_(\w+) && motherItem != ITEM_(\w+_INCENSE)', daycare))
    if set(incense) != {'AZURILL', 'WYNAUT'}:
        raise ValueError('Cannot resolve Emerald’s two incense Eggs')
    for child, adult in babies.items():
        parent = dex[adult]['name']
        if child == 'TYROGUE':
            parent = 'Hitmonlee, Hitmonchan or Hitmontop'
        note = f'Breed {parent} with Ditto.'
        if child in incense:
            note += f' Give one parent {incense[child].replace("_", " ").title()}.'
        if child not in ('PICHU', 'IGGLYBUFF', 'AZURILL', 'WYNAUT'):
            note += ' This family requires a trade into Emerald first.'
        add(child, 'Pokémon Day Care', 'DayCare', 'Breeding', note,
            folder='Route117', via='Route 117', related=adult)

    event('AquaHideout_B1F', 'Aqua Hideout · B1F', 'LilycoveCity', 'Static encounter',
          'Check the Poké Balls in the room with the Master Ball.', 'Lilycove City')
    event('NewMauville_Inside', 'New Mauville', 'Route110', 'Static encounter',
          'Some of the Poké Balls on the floor are Voltorb.', 'Route 110')
    event('Route120', 'Route 120', 'Route120', 'Devon Scope',
          'Steven reveals a hidden Kecleon on the bridge. Use the scope to find the others.')
    shared = (root/'data/scripts/kecleon.inc').read_text()
    level = re.search(r'setwildbattle SPECIES_KECLEON, (\d+)', shared)[1]
    add('KECLEON', 'Route 119', 'Route119', 'Devon Scope',
        'Use the scope at an invisible obstacle.', folder='Route119', level=level)
    event('BattleFrontier_OutsideEast', 'Battle Frontier', 'BattleFrontier', 'Static encounter',
          'Use the Wailmer Pail on the odd tree by the water.')
    event('SkyPillar_Top', 'Sky Pillar', 'SkyPillar', 'Static encounter',
          'After the crisis in Sootopolis, return to the summit with the Mach Bike.')
    for folder, place, target, via, clue in (
        ('DesertRuins', 'Desert Ruins', 'Route111Desert', 'Route 111', 'Use Rock Smash in the ruins.'),
        ('IslandCave', 'Island Cave', 'Route105', 'Route 105', 'Walk a full lap along the cave wall.'),
        ('AncientTomb', 'Ancient Tomb', 'Route120', 'Route 120', 'Use Flash in the middle of the room.'),
    ):
        event(folder, place, target, 'Static encounter', f'Unlock the Sealed Chamber first. {clue}', via)

    # These two caves move. Expose all possible routes as conditional links
    # rather than making one permanent pin on a route chosen arbitrarily.
    weather = (root/'include/constants/weather.h').read_text()
    for kind, place, sign in (('TERRA', 'Terra Cave', 'drought'), ('MARINE', 'Marine Cave', 'downpour')):
        routes = re.findall(r'#define ABNORMAL_WEATHER_ROUTE_(\d+)_\w+\s+\('+kind+r'_CAVE_LOCATIONS_START', weather)
        if len(set(routes)) != 4:
            raise ValueError(f'Unexpected {kind} cave route list')
        folder = place.replace(' ', '') + '_End'
        key, level = re.search(r'setwildbattle SPECIES_(\w+), (\d+)', script(folder)).groups()
        for route in dict.fromkeys(routes):
            add(key, place, f'Route{route}', 'Moving cave',
                f'Possible {sign} site. Check the Weather Institute after the Hall of Fame.',
                via=f'Route {route}', folder=f'Route{route}', level=level)

    # Red and blue are the first two choices in MultichoiceList_TVLati.
    # No live save is available to identify the roamer’s current route.
    level = re.search(r'ROAMER->level = (\d+)', (root/'src/roamer.c').read_text())[1]
    for key, color, other in [('LATIAS', 'red', 'blue'), ('LATIOS', 'blue', 'red')]:
        add(key, 'Hoenn', None, 'Roaming',
            f'After the Hall of Fame, pick {color} in the TV scene at home. Its route changes.', level=level)
        event('SouthernIsland_Interior', 'Southern Island', 'SouthernIsland', 'Event',
              f'Requires the Eon Ticket and the {other} TV choice.', keys=[key])
    for folder, place, target, note in [
        ('NavelRock_Top', 'Navel Rock · Summit', 'NavelRock_Top', 'Requires the MysticTicket.'),
        ('NavelRock_Bottom', 'Navel Rock · Bottom', 'NavelRock_Bottom', 'Requires the MysticTicket.'),
        ('BirthIsland_Exterior', 'Birth Island', 'BirthIsland', 'Requires the AuroraTicket. Solve the triangle puzzle.'),
        ('FarawayIsland_Interior', 'Faraway Island', 'MewForest', 'Requires the Old Sea Map. Chase Mew in the forest.'),
    ]:
        event(folder, place, target, 'Event', note)
    for key in ('JIRACHI', 'CELEBI'):
        add(key, 'Outside Emerald', None, 'Distribution',
            'Trade from a compatible game that received this Pokémon. No encounter in Emerald.')

    # Parse Emerald's own broadcast list only. Imported TV shows from mixed
    # records are save-dependent and are not permanent wild locations.
    outbreaks = (root/'src/tv.c').read_text().split('sPokeOutbreakSpeciesList[] =', 1)[1].split('};', 1)[0]
    for key, level, route in re.findall(r'\.species = SPECIES_(\w+),.*?\.level = (\d+),\s*\.location = MAP_NUM\(MAP_ROUTE(\d+)\)', outbreaks, re.S):
        add(key, f'Route {route}', f'Route{route}', 'TV outbreak',
            'After the Hall of Fame, watch TV for an active outbreak.', folder=f'Route{route}', level=level)

    # Do not let a missing wild table silently turn a native species into
    # a trade-only species. Evolution-only entries lead to the predecessor.
    for key, entry in dex.items():
        if key in parents:
            source, note = parents[key]
            add(key, dex[source]['name'], None, 'Evolution', note, special=False, related=source)
        if not rows[key] and not wild.get(key):
            if entry['hoenn'] and key not in {'SURSKIT', 'MEDITITE', 'ROSELIA', 'ZANGOOSE', 'LUNATONE'}:
                raise ValueError(f'Missing Hoenn acquisition for {key}')
            add(key, 'Outside Emerald', None, 'Link trade',
                'Trade from a compatible game. No regular encounter in Emerald.', special=False)
    return rows
