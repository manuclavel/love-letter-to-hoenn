"""Compile the atlas's wild Pokémon from the supplied Emerald checkout."""
from collections import defaultdict
import json
from pathlib import Path
import re
from PIL import Image
from atlas_maps import atlas_layout, maps
from collision import Ground
from field_graphics import FieldGraphics
from motion import build, layouts, root

LAND={'MB_TALL_GRASS','MB_LONG_GRASS','MB_ASHGRASS','MB_DEEP_SAND','MB_CAVE','MB_INDOOR_ENCOUNTER'}
WATER={'MB_OCEAN_WATER','MB_POND_WATER'}


def party_icon(species):
    # Repack the two original vertical frames as a horizontal strip.
    # Align their feet to the baseline. Palette index zero is transparent.
    with Image.open(root/'graphics/pokemon'/species.lower()/'icon.png') as icon:
        assert icon.mode=='P' and icon.size==(32,64)
        # Narrow species can move between obstacles a single tile apart.
        left,_,right,_=icon.getbbox()
        width=16 if left>=8 and right<=24 else 32
        pad=(32-width)//2
        sheet=Image.new('P',(width*2,32))
        sheet.putpalette(icon.getpalette())
        for i in range(2):
            frame=icon.crop((pad,i*32,32-pad,i*32+32))
            sheet.paste(frame,(width*i,32-frame.getbbox()[3]))
        return sheet


def wild_sprite(title, graphics, sheet_url, compile_frames):
    # Use the regular species descriptor. This excludes dolls, bridge
    # shadows and the separate EnemyZigzagoon used in Birch's rescue.
    if title in graphics.info:
        path,w,h,anim=graphics.resolve(title)
        if path.startswith('pokemon/'):
            # Preserve the indexed palette and all native offsets, including
            # the transparent space underneath Wingull's wings.
            with Image.open(root/'graphics/object_events/pics'/path) as sheet:
                assert sheet.mode=='P' and sheet.height==h and sheet.width%w==0, path
                sprite=dict(w=w,h=h,anim=anim)
                table=compile_frames(sprite,sheet.width,'URDL')
                assert all(table.get(action+d) for action in ('FACE','GO') for d in 'URDL'), title
                frame,_,flip=table['FACED'][0]
                return sheet_url(sheet),dict(sprite,frame=frame,flip=flip)

    sheet=party_icon(title)
    return sheet_url(sheet),dict(w=sheet.width//2,h=sheet.height,anim='WildIcon',frame=0,flip=False)


def occupied(events, paths):
    # Leave an extra tile on all sides of every object's footprint and
    # every square a walker can visit. This also separates nearby sprites.
    blocked=set()
    for o in events:
        x,y=o['x'],o['y']
        graph=paths.get(f'{x},{y}',{}).get('graph') or ['0,0']
        for node in graph:
            i,j=map(int,node.split(','))
            blocked.update((x+i+dx,y+j+dy) for dx in (-1,0,1) for dy in (-1,0,1))
    return blocked


def compile_wildlife(routes, objects, sheet_url, compile_frames, doors):
    graphics=FieldGraphics(root)
    placements=json.loads(Path('data/wildlife.json').read_text())
    groups=json.loads((root/'src/data/wild_encounters.json').read_text())['wild_encounter_groups']
    tables=next(g for g in groups if g['label']=='gWildMonHeaders')
    wild={e['map']:e for e in tables['encounters']}
    names=re.findall(r'^\s*(MB_\w+)',(root/'include/constants/metatile_behaviors.h').read_text(),re.M)
    source=json.loads((root/'data/maps/BattleFrontier_BattlePalaceCorridor/map.json').read_text())
    azurill=next(e for e in source['object_events'] if e['graphics_id']=='OBJ_EVENT_GFX_AZURILL')
    assert azurill['movement_type']=='MOVEMENT_TYPE_WANDER_AROUND'
    sheets={}
    sprites={}
    visitors=defaultdict(list)
    for file,parts in maps.items():
        blocked=occupied(objects[file],routes[file])
        # Every possible weather site must remain clickable, including
        # alternate dive patches selected from the Pokédex.
        for door in doors:
            if door['route']!=file:continue
            for dx,dy,_ in door['stamps']:
                tx,ty=door['x']+dx//16,door['y']+dy//16
                blocked.update((tx+i,ty+j) for i in (-1,0,1) for j in (-1,0,1))
        for name,ox,oy in parts:
            m=json.loads((root/'data/maps'/name/'map.json').read_text())
            encounters=wild.get(m['id'])
            if not encounters or name not in placements:
                continue
            if name=='Route130':
                m['layout']='LAYOUT_ROUTE130_MIRAGE_ISLAND'
            ground=Ground(root,layouts[atlas_layout(name,m)])
            guests=[]
            walkable=set()
            for title,x,y in placements.pop(name):
                species='SPECIES_'+title.upper()
                here=names[ground.attributes(ground.cell(x,y))&255]
                methods=('water_mons','fishing_mons') if here in WATER else ('land_mons',)
                method=next((k for k in methods if k in encounters and encounters[k]['encounter_rate']
                             and any(mon['species']==species for mon in encounters[k]['mons'])),None)
                if not method:
                    raise ValueError(f'{title} cannot be encountered at {name} ({x},{y})')
                habitat=WATER if here in WATER else LAND
                # Keep the original three Mirage Island walks, including
                # ordinary grass directly beside the encounter grass.
                if name=='Route130':
                    habitat=LAND|{'MB_NORMAL'}
                if title not in sheets:
                    sheets[title],sprites[title]=wild_sprite(title,graphics,sheet_url,compile_frames)
                sprite=sprites[title]
                width=sprite['w']
                # Zero movement range becomes one in event_object_movement.c.
                for u in range(x-1,x+2):
                    for v in range(y-1,y+2):
                        if (u+ox,v+oy) in blocked:continue
                        if width>16 and any(ground.cell(u+k,v)&0xc00 for k in (-1,1)):continue
                        cell=ground.cell(u,v)
                        if cell&0xc00 or names[ground.attributes(cell)&255] not in habitat:continue
                        if ground.foreground(u,v,cell>>12,width,min(24,sprite['h'])):continue
                        walkable.add((u,v))
                if (x,y) not in walkable:
                    raise ValueError((name,title,x,y,'blocked home'))
                m['object_events'].append(dict(azurill,x=x,y=y))
                guests.append(dict(sprite,title=title,kind='pokemon',x=x+ox,y=y+oy,
                                   ordinary=True,opening=True,
                                   encounter=method,source=name))
            # The same graph builder as the residents, restricted to habitat.
            paths=build(name,ox,oy,guests,map_data=m,walkable=walkable)
            for o in guests:
                o['path']=paths[f"{o['x']},{o['y']}"]
                assert o['path']['graph']['0,0'], (name,o['title'],'no legal steps')
                for node in o['path']['graph']:
                    i,j=map(int,node.split(','))
                    assert (o['x']+i,o['y']+j) not in blocked,(name,o['title'],node)
                blocked.update(occupied([o],paths))
            visitors[file].extend(guests)
    assert not placements, ('unmatched encounter maps',list(placements))
    return dict(sheets=sheets,maps=visitors)
