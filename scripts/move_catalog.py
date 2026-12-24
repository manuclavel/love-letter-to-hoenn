"""Generate the Move Dex from the local Emerald source and expanded Pokédex."""
import json,re,struct,sys
from pathlib import Path
from PIL import Image
from cache import cache
from dex_species import _colored

root=Path(sys.argv[1]).resolve()
out=cache/'pokedex'
dex=json.loads((out/'entries.json').read_text())
def read(path):
    return (root/path).read_text()
def constants(file,prefix):
    return {k:int(v) for k,v in re.findall(r'^#define '+prefix+r'_(\w+)\s+(\d+)\s*$',read('include/constants/'+file+'.h'),re.M)}
def field(body,key):
    return re.search(r'\.'+key+r'\s*=\s*(-?\w+)',body)[1]
species=constants('species','SPECIES')
ids=constants('moves','MOVE')
battle=dict(re.findall(r'\[MOVE_(\w+)\]\s*=\s*\{(.*?)\}',read('src/data/battle_moves.h'),re.S))
s=read('src/data/contest_moves.h').replace('[MOVE_NONE] = {0},','')
contest=dict(re.findall(r'\[MOVE_(\w+)\]\s*=\s*\{(.*?)\n    \}',s,re.S))
effects=dict(re.findall(r'\[(CONTEST_EFFECT_\w+)\]\s*=\s*\{(.*?)\}',s,re.S))
pointers=dict(re.findall(r'\[(CONTEST_EFFECT_\w+)\]\s*=\s*(gText_\w+)',read('src/data/contest_text_tables.h')))
strings={name:''.join(re.findall(r'\.string "([^"]+)"',body)).replace('\\n',' ').rstrip('$') for name,body in re.findall(r'(gText_\w+)::(.*?)(?=\n\w+::|\Z)',read('data/text/contest_strings.inc'),re.S)}
eggs={k:re.findall(r'MOVE_(\w+)',v) for k,v in re.findall(r'egg_moves\(([A-Z0-9_]+),(.*?)\)',read('src/data/pokemon/egg_moves.h'),re.S)}
presets={'TACKLE':['MUDKIP','ZIGZAGOON',0],'EMBER':['TORCHIC','WURMPLE',1],
 'WATER_GUN':['MUDKIP','NUMEL',5],'THUNDERBOLT':['MANECTRIC','PELIPPER',4],
 'PSYCHIC':['GARDEVOIR','BRELOOM',7],'EARTHQUAKE':['SWAMPERT','AGGRON',6],
 'SURF':['KYOGRE','NUMEL',4],'FLY':['SWELLOW','BRELOOM',10],
 'TRANSFORM':['DITTO','ABSOL',9],'HYPER_BEAM':['RAYQUAZA','SLAKING',18]}
def hearts(body,name):
    n=int(field(body,name),0)
    return None if n==255 else n//10
mons={}
rows={}
for key,m in sorted(dex['moves'].items(),key=lambda pair:ids[pair[0]]):
    b=battle[key]
    c=contest[key]
    effect=field(c,'effect')
    e=effects[effect]
    desc=strings[pointers[effect]]
    assert desc and '$' not in desc, (key,desc)
    rows[key]=dict(m,id=ids[key],key=key,priority=int(field(b,'priority')),
        chance=int(field(b,'secondaryEffectChance')),target=field(b,'target')[12:],
        contact='FLAG_MAKES_CONTACT' in b,contest=field(c,'contestCategory')[17:].title(),
        appeal=hearts(e,'appeal'),jam=hearts(e,'jam'),effect=desc,
        follows=re.findall('COMBO_STARTER_(\\w+)',c.partition('.comboMoves')[2]),
        preview=presets.get(key),learn=[])
for mon in dex['entries']:
    key=mon['key']
    mons[key]=[mon['name'],mon['id'],species[key]]
    guide=mon['guide']
    for label,move in guide['level']+guide['machines']:
        rows[move]['learn'].append([key,label])
        if isinstance(label,str):rows[move]['machine']=label
    for move in guide['tutors']:
        rows[move]['learn'].append([key,'Tutor'])
    for move in eggs.get(key,[]):
        rows[move]['learn'].append([key,'Egg'])
# This Light Ball exception lives in GiveVoltTackleIfLightBall, outside egg_moves.h.
assert 'MOVE_VOLT_TACKLE' in read('src/daycare.c')
rows['VOLT_TACKLE']['learn'].append(['PICHU','Light Ball egg'])
assert len(rows)==354 and len(mons)==386 and len(eggs)>100
assert sum('machine' in m for m in rows.values())==58
for key,(a,b,env) in presets.items():
    assert a in {v[0] for v in rows[key]['learn']},key
assert all(k in rows for row in rows.values() for k in row['follows'])
import base64,io
for type_name in ('Cool','Beauty','Cute','Smart','Tough','Mystery'):
    file='mystery' if type_name=='Mystery' else 'contest_'+type_name.lower()
    buf=io.BytesIO()
    Image.open(root/('graphics/types/'+file+'.png')).save(buf,format='PNG',transparency=0)
    dex['badges'][type_name]='data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode()
data=dict(moves=rows,mons=mons,badges=dex['badges'])
from move_service import complete_presets
complete_presets(data)
(out/'moves.json').write_text(json.dumps(data,separators=(',',':'),ensure_ascii=False))
print('Moves:',len(rows),'species:',len(mons),'methods:',sum(len(v['learn']) for v in rows.values()))
# Original summary screen tile indices from DrawContestMoveHearts.
folder=root/'graphics/summary_screen'
sheet=Image.open(folder/'tiles.png')
palette=sheet.getpalette()
def tile(code):
    x,y=(code&15)*8,(code&1023)//16*8
    im=sheet.crop((x,y,x+8,y+8)).point(lambda c:c%16)
    offset=(code>>12)*48
    im=_colored(im,palette[offset:offset+48])
    if code&1024:im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    if code&2048:im=im.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    return im
icons=Image.new('RGBA',(32,8))
for i,code in enumerate((0x1039,0x103A,0x103D,0x103C)):
    icons.paste(tile(code),(i*8,0))
icons.save(out/'move-hearts.png')
for page in ('battle','contest'):
    screen=Image.new('RGBA',(240,160))
    for i,code in enumerate(struct.unpack('<1024H',(folder/('page_'+page+'_moves.bin')).read_bytes())):
        if i%32<30 and i//32<20:screen.paste(tile(code),(i%32*8,i//32*8))
    screen.save(out/('move-'+page+'.png'))
