"""Audit one native demonstration per move. Optional trace logs avoid rerendering."""
import csv, json, re, struct, subprocess, sys, zlib
from pathlib import Path
from cache import cache

root = Path(sys.argv[1])
clips = Path(sys.argv[2])
def read(name):
    return (root / name).read_text()

def table(filename, label):
    text = read('data/' + filename + '.s').split(label + '::', 1)[1]
    return re.findall(r'^\s*\.4byte\s+(\w+)', text, re.M)

effects = dict(re.findall(r'#define (EFFECT_\w+)\s+(\d+)', read('include/constants/battle_move_effects.h')))
ids = dict(re.findall(r'#define MOVE_(\w+)\s+(\d+)', read('include/constants/moves.h')))
moves = dict(re.findall(r'\[MOVE_(\w+)\]\s*=\s*\{(.*?)\}', read('src/data/battle_moves.h'), re.S))
scripts = table('battle_scripts_1', 'gBattleScriptsForMoveEffects')
animations = table('battle_anim_scripts', 'gBattleAnims_Moves')
data = json.loads((cache/'pokedex/moves.json').read_text())
logs = {}
for path in sys.argv[3:]:
    for line in Path(path).read_text().splitlines():
        key, bits, count, settings = line.split()
        logs[key] = int(bits, 16), int(count), int(settings)

def trace(m):
    if sys.argv[3:]:
        return logs[m['key']]
    a,b,env = m['preview']
    for settings in range(0,192,16):
        args = m['id'], data['mons'][a][2], data['mons'][b][2], env, settings
        p = subprocess.run([sys.executable, str(Path(__file__).with_name('move_render.py')),
                            *map(str,args), '--trace'], capture_output=True, timeout=60)
        if p.returncode == 3:
            continue
        p.check_returncode()
        bits,count = p.stderr.split()[-2:]
        return int(bits,16), int(count), settings
    raise ValueError(m['key'])

rows = []
for m in sorted(data['moves'].values(), key=lambda m:m['id']):
    key, i = m['key'], m['id']
    assert int(ids[key]) == i == len(rows)+1 and animations[i] == 'Move_'+key, key
    effect = re.search(r'\.effect\s*=\s*(EFFECT_\w+)', moves[key])[1]
    target = re.search(r'\.target\s*=\s*MOVE_TARGET_(\w+)', moves[key])[1]
    script = scripts[int(effects[effect])]
    flags, frames, settings = trace(m)
    with (clips/f'move-{i}.bin').open('rb') as f:
        header = zlib.decompressobj().decompress(f.read(4096),20)
    assert struct.unpack_from('<I', header)[0] == frames, key
    assert flags & 0x4000001f == 0x40000014, key
    hits, changes, turns = (flags>>12)&15, (flags>>16)&15, (flags>>23)&7
    required = {'BOTH':10, 'FOES_AND_ALLY':14}.get(target,0)
    if required:
        assert flags & 0x400000 and (hits|changes)&required == required, key
    if key in ('FUTURE_SIGHT','DOOM_DESIRE'):
        assert turns == 3 and flags & 0x200000 and hits & 2, key
    if key in ('SUNNY_DAY','RAIN_DANCE','HAIL','SANDSTORM'):
        assert turns == 1 and flags & 0x100000, key
    def names(mask):
        return '+'.join(name for n,name in enumerate(('user','foe','ally','foe2')) if mask & (1<<n))
    rows.append([i,key,effect,script,animations[i],target,4 if flags&0x400000 else 2,
                 names(hits),names(changes),turns,frames,settings>>4,hex(flags)])
assert len(rows)==354
out = csv.writer(sys.stdout,lineterminator='\n')
out.writerow('id move effect script animation_table_entry target battlers hit_flash stat_or_status end_turns frames seed_index trace'.split())
out.writerows(rows)
