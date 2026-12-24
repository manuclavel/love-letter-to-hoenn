"""Audit compiled wild walks against Emerald's source tables after animation_cache.py."""
from collections import Counter
import json
from pathlib import Path
import re
import sys

from atlas_maps import maps
from cache import cache
from collision import Ground
from field_graphics import FieldGraphics

root = Path(sys.argv[1]) if len(sys.argv)>1 else Path.home()/'Downloads/pokeemerald-master'

def read(path):
    return json.loads(path.read_text())


tiles = read(cache/'animations/tiles.json')
actors = read(cache/'animations/actors.json')['wildlife']
objects = read(cache/'sprites/objects.json')
paths = read(Path('data/motion.json'))
placements = read(Path('data/wildlife.json'))
tables = read(root/'src/data/wild_encounters.json')['wild_encounter_groups']
table = next(g for g in tables if g['label']=='gWildMonHeaders')
encounters = {e['map']:e for e in table['encounters']}
layouts = {e['id']:e for e in read(root/'data/layouts/layouts.json')['layouts']}
graphics = FieldGraphics(root)
names = re.findall(r'^\s*(MB_\w+)',(root/'include/constants/metatile_behaviors.h').read_text(),re.M)
flags = dict(re.findall(r'^\s*\[(MB_\w+)\]\s*=\s*([^,\n]+)',(root/'src/metatile_behavior.c').read_text(),re.M))
expected = Counter((name,*entry) for name,group in placements.items() for entry in group)
actual = Counter()
positions = 0

def reserve(blocked,x,y):
    blocked.update((x+i,y+j) for i in (-1,0,1) for j in (-1,0,1))

for file,guests in actors['maps'].items():
    # Build the exclusion zone independently from every door and walker.
    blocked = set()
    for door in tiles['doors']:
        if door['route']==file:
            for u,v,_ in door['stamps']:
                reserve(blocked,door['x']+u//16,door['y']+v//16)
    for obj in objects[file]:
        route = paths[file].get(f"{obj['x']},{obj['y']}",{})
        for delta in route.get('graph') or ['0,0']:
            dx,dy = map(int,delta.split(','))
            reserve(blocked,obj['x']+dx,obj['y']+dy)
    for guest in guests:
        title,name = guest['title'],guest['source']
        _,ox,oy = next(part for part in maps[file] if part[0]==name)
        source = read(root/'data/maps'/name/'map.json')
        key = 'LAYOUT_ROUTE130_MIRAGE_ISLAND' if name=='Route130' else source['layout']
        ground = Ground(root,layouts[key])
        x,y = guest['x']-ox,guest['y']-oy
        actual[name,title,x,y] += 1
        method = guest['encounter']
        slots = encounters[source['id']][method]
        assert slots['encounter_rate'] and any(s['species']=='SPECIES_'+title.upper() for s in slots['mons']), (name,title,method)
        native = title in graphics.info and graphics.resolve(title)[0].startswith('pokemon/')
        assert (guest['anim']!='WildIcon')==native, (name,title)
        graph = guest['path']['graph']
        assert graph['0,0'], (name,title)
        cells = set()
        for delta in graph:
            dx,dy = map(int,delta.split(','))
            u,v = x+dx,y+dy
            cell = ground.cell(u,v)
            behavior = names[ground.attributes(cell)&255]
            where = name,title,u,v,behavior
            assert not cell & 0xc00 and (u+ox,v+oy) not in blocked, where
            # Mirage Island's original trio also steps into plain grass.
            if name!='Route130' or behavior!='MB_NORMAL':
                assert 'TILE_FLAG_HAS_ENCOUNTERS' in flags[behavior], where
                assert ('TILE_FLAG_SURFABLE' in flags[behavior])==(method!='land_mons'), where
            cells.add((u+ox,v+oy))
            positions += 1
        for u,v in cells:
            reserve(blocked,u,v)
assert actual==expected, (actual-expected,expected-actual)
assert {title for _,title,_,_ in actual}==set(actors['sheets'])
print(f"Verified {sum(actual.values())} sightings, {len(actors['sheets'])} species and {positions} reachable tiles.")
