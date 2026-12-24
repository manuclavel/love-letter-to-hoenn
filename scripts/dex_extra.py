"""Build the field guide from the user's local pokeemerald checkout."""
import base64
import re
from io import BytesIO

from dex_species import _colored, _frame, _palette, _spinda


def shiny(root, key):
    folder = root / 'graphics/pokemon' / key.lower()
    art = {'UNOWN': folder/'a', 'CASTFORM': folder/'normal'}.get(key, folder)
    front = _frame(art/'anim_front.png', 64, int(key == 'DEOXYS'))
    if key == 'SPINDA':
        _spinda(root, front)
    colors = _palette((art if key == 'CASTFORM' else folder)/'shiny.pal')
    buf = BytesIO()
    _colored(front, colors).save(buf, format='PNG')
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()


def expand(root, data):
    def read(name):
        return (root/'src/data'/name).read_text()

    def blocks(name):
        parts = re.split(r'\[SPECIES_(\w+)\]\s*=', read('pokemon/'+name+'.h'))
        return dict(zip(parts[1::2], parts[2::2]))

    def descriptions(text, prefix):
        strings = {key: ''.join(re.findall(r'"([^"]*)"', body)).replace('\\n', ' ')
                   for key, body in re.findall(r'const u8 (\w+)\[\]\s*=\s*_\((.*?)\);', text, re.S)}
        return {key: strings[label] for key, label in re.findall(
            r'\['+prefix+r'_(\w+)(?: - 1)?\]\s*=\s*(\w+Description)', text)}

    def names(text, prefix):
        return dict(re.findall(r'\['+prefix+r'_(\w+)\]\s*=\s*_\("([^"]+)"\)', text))

    data['statPanel'] = stat_panel(root)
    cave = (root/'src/pokemon.c').read_text().split('sAlteringCaveWildMonHeldItems[] =', 1)[1].split('};', 1)[0]
    cave_items = dict(re.findall(r'{SPECIES_([A-Z_]+), +ITEM_([A-Z_]+)}', cave))
    info = blocks('species_info')
    evo = blocks('evolution')
    machines = blocks('tmhm_learnsets')
    tutors = blocks('tutor_learnsets')
    pointers = dict(re.findall(r'\[SPECIES_(\w+)\]\s*=\s*(\w+)', read('pokemon/level_up_learnset_pointers.h')))
    levels = {label: [(int(n), move) for n, move in re.findall(r'LEVEL_UP_MOVE\(\s*(\d+),\s*MOVE_(\w+)\)', body)]
              for label, body in re.findall(r'const u16 (\w+)\[\]\s*=\s*\{(.*?)\};', read('pokemon/level_up_learnsets.h'), re.S)}
    tm = re.findall(r'^\s*F\((\w+)\)', (root/'include/constants/tms_hms.h').read_text(), re.M)
    assert len(tm) == 58
    ability_text = read('text/abilities.h')
    abilities = names(ability_text, 'ABILITY')
    desc = descriptions(ability_text, 'ABILITY')
    moves = names(read('text/move_names.h'), 'MOVE')
    effects = descriptions(read('text/move_descriptions.h'), 'MOVE')
    data['moves'] = {}
    for key, body in re.findall(r'\[MOVE_(\w+)\]\s*=\s*\{(.*?)\}', read('battle_moves.h'), re.S):
        if key == 'NONE':
            continue
        fields = dict(re.findall(r'\.(\w+)\s*=\s*(\w+)', body))
        data['moves'][key] = dict(name=moves[key], text=effects[key], type=fields['type'][5:].title(),
                                  power=int(fields['power']), pp=int(fields['pp']), accuracy=int(fields['accuracy']))
    speed = (root/'src/pokemon.c').read_text().split('sDeoxysBaseStats[] =', 1)[1].split('};', 1)[0]
    deoxys = dict(re.findall(r'\[STAT_(\w+)\]\s*=\s*(\d+)', speed))
    ids = {e['key']: e['id'] for e in data['entries']}
    for e in data['entries']:
        key = e['key']
        body = info[key]
        fields = dict(re.findall(r'\.(\w+)\s*=\s*(\w+)', body))
        stats = [int(fields['base'+s]) for s in ('HP','Attack','Defense','SpAttack','SpDefense','Speed')]
        if key == 'DEOXYS':
            stats = [int(deoxys[k]) for k in ('HP','ATK','DEF','SPATK','SPDEF','SPEED')]
        skills = [a for a in re.findall(r'ABILITY_(\w+)', body) if a != 'NONE']
        groups = list(dict.fromkeys(re.findall(r'EGG_GROUP_(\w+)', body)))
        edges = [(method, value, ids[target]) for method, value, target in re.findall(
            r'\{EVO_(\w+),\s*(\w+),\s*SPECIES_(\w+)\}', evo.get(key, ''))]
        known = re.findall(r'\.(\w+)\s*=\s*TRUE', machines[key])
        assert set(known) <= set(tm), key
        learn = levels[pointers[key]]
        teach = re.findall(r'TUTOR\(MOVE_(\w+)\)', tutors[key])
        assert learn and skills and groups and all(k in data['moves'] for k in known+teach+[m for _,m in learn]), key
        e['guide'] = dict(stats=stats, cave=cave_items.get(key), shiny=shiny(root, key), abilities=[(abilities[a], desc[a]) for a in skills],
                          groups=groups, cycles=int(fields['eggCycles']), evolution=edges,
                          held=[fields[k][5:] for k in ('itemCommon','itemRare')],
                          level=learn, tutors=teach, machines=[(f'TM{i+1:02}' if i<50 else f'HM{i-49:02}',m)
                                                              for i,m in enumerate(tm) if m in known])
    assert sum(len(e['guide']['evolution']) for e in data['entries']) == read('pokemon/evolution.h').count('{EVO_')



def stat_panel(root):
    import struct
    from PIL import Image
    directory = root/'graphics/summary_screen'
    panel = Image.new('RGBA', (160, 56))
    with Image.open(directory/'tiles.png') as sheet:
        palette = sheet.getpalette()
        tiles = struct.unpack('<1024H', (directory/'page_skills.bin').read_bytes())
        for y in range(7):
            for x in range(20):
                code = tiles[(y+6)*32+x+10]
                u, v = (code & 15)*8, ((code & 1023)//16)*8
                tile = sheet.crop((u,v,u+8,v+8)).point(lambda c: c % 16)
                start = (code >> 12)*48
                if code & 1024:
                    tile = tile.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                if code & 2048:
                    tile = tile.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
                panel.paste(_colored(tile, palette[start:start+48]), (x*8,y*8))
    buf = BytesIO()
    panel.save(buf, format='PNG')
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()
