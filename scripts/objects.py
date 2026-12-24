"""Build static atlas annotations from the pinned Emerald decompilation."""
from pathlib import Path
import json,re,struct,zlib,collections,sys
from PIL import Image
from cache import cache
from placements import position, fixed_stage_pose, INTERIORS, story, GIFTS

from collision import Ground
from field_graphics import FieldGraphics
from npc_names import NpcNames

GIFT_SPECIES = {
    'LavaridgeTown_EventScript_EggWoman':['Wynaut'],
    'Route119_WeatherInstitute_2F_EventScript_WeatherScientist':['Castform'],
    'RustboroCity_DevonCorp_2F_EventScript_FossilScientist':['Lileep','Anorith'],
    'Route101_EventScript_BirchsBag':['Treecko','Torchic','Mudkip'],
}

root=Path(sys.argv[1]) if len(sys.argv)>1 else cache/'maps'
out=cache/'sprites'
out.mkdir(exist_ok=True)
graphics=FieldGraphics(root)
names=NpcNames(root)
init=(root/'data/scripts/new_game.inc').read_text()
berries=dict(re.findall(r'setberrytree (\w+),\s+ITEM_TO_BERRY\(ITEM_(\w+)_BERRY\)',init))
hidden=set(re.findall(r'setflag (FLAG_\w+)',init))
from atlas_maps import atlas_layout, maps, world
def transparent(path):
    # GBA object palette entry zero is transparent.
    raw=path.read_bytes()
    assert raw[25]==3
    i=8
    while i<len(raw):
        length=int.from_bytes(raw[i:i+4],'big')
        if raw[i+4:i+8]==b'tRNS':return raw
        if raw[i+4:i+8]==b'IDAT':break
        i+=12+length
    chunk=b'tRNS\x00'
    return raw[:i]+struct.pack('>I',1)+chunk+struct.pack('>I',zlib.crc32(chunk))+raw[i:]
def sprite(o):
    k=o['graphics_id'][14:]
    if k=='BERRY_TREE':
        fruit=berries[o['trainer_sight_or_berry_tree_id']].lower()
        fruit={'bluk':'razz','nanab':'mago','pinap':'iapapa','qualot':'wepear'}.get(fruit,fruit)
        return 'berry_trees/'+fruit+'.png',16,32,4,False,None
    if k.startswith('VAR_'):
        k='RIVAL_MAY_MACH_BIKE' if 'BIKE' in o['flag'] else 'RIVAL_MAY_NORMAL'
    path,w,h,anim=graphics.resolve(graphics.ids[k])
    face=o['movement_type'].split('_')[-1]
    if k=='PROF_BIRCH' and 'BATTLE' in o['flag']:face='RIGHT'
    return path,w,h,{'LEFT':2,'RIGHT':2,'UP':1}.get(face,0),face=='RIGHT',anim
layouts={l['id']:l for l in json.loads((root/'data/layouts/layouts.json').read_text())['layouts']}
checked=omitted=0
data={};errors=collections.Counter();stats=collections.Counter()
for file,parts in maps.items():
    data[file]=[]
    for name,dx,dy in parts:
        m=json.loads((root/'data/maps'/name/'map.json').read_text())
        events=m['object_events']
        layout=layouts[atlas_layout(name,m)]
        ground=Ground(root,layout)
        warps={(warp['x'],warp['y']) for warp in m['warp_events']}
        for o in events:
            k=o.get('graphics_id','')[14:]
            if k=='BERRY_TREE' and '_SOIL' in o['trainer_sight_or_berry_tree_id']:continue
            stop=position(name,o)
            if stop is None:
                omitted+=1
                continue
            try:
                path,w,h,frame,flip,anim=sprite(o)
                png=transparent(root/'graphics/object_events/pics'/path)
            except Exception as e:
                errors[(k,str(e))]+=1
                continue
            sw,sh=struct.unpack('>II',png[16:24])
            if sw<w*(frame+1):frame=0;flip=flip and k=='SS_TIDAL'
            if (sw<w or sh<h):print('size',path,sw,sh,w,h)
            asset=path.replace('/','-')
            # The three golems share indices, with different NPC palette slots.
            if k in ('REGIROCK','REGICE','REGISTEEL'):
                body=graphics.info[graphics.ids[k]]
                pal=re.search(r'\.paletteTag = OBJ_EVENT_PAL_TAG_(NPC_\d+)',body)[1].lower()
                colors=(root/'graphics/object_events/palettes'/(pal+'.pal')).read_text().splitlines()[3:19]
                path='pokemon/'+k.lower()+'.png'
                asset=path.replace('/','-')
                with Image.open(root/'graphics/object_events/pics/pokemon/regi.png') as sheet:
                    sheet.putpalette([int(c) for line in colors for c in line.split()])
                    sheet.save(out/asset,transparency=0,bits=4)
            else:
                (out/asset).write_bytes(png)
            flag=o['flag']
            category=path.split('/')[0]
            title=path.split('/')[-1][:-4].replace('_',' ').title()
            if category=='berry_trees':title=berries[o['trainer_sight_or_berry_tree_id']].title()+' Berry'
            if k=='ZIGZAGOON_1':title='Zigzagoon';frame=1
            ordinary=flag not in hidden and not flag.startswith('FLAG_HIDE_') and k not in ('TRUCK','KECLEON_BRIDGE_SHADOW')
            if k=='FAT_MAN' and name=='LittlerootTown':ordinary=True
            if flag=='FLAG_HIDE_ROUTE_101_BOY':ordinary=True
            if k=='SS_TIDAL' and name=='FarawayIsland_Entrance':ordinary=True;title='S.S. Tidal'
            if name in ('NavelRock_Top','NavelRock_Bottom','FarawayIsland_Interior','BirthIsland_Exterior','SkyPillar_Top') and category=='pokemon':
                ordinary=True
                if k=='HOOH':title='Ho-Oh'
            if k in ('REGIROCK','REGICE','REGISTEEL','ROOFTOP_SALE_WOMAN'):ordinary=True
            if name in ('TerraCave_End','MarineCave_End') and category=='pokemon':
                ordinary=True
                title='Groudon' if name=='TerraCave_End' else 'Kyogre'
            if flag in ('FLAG_HIDE_AQUA_HIDEOUT_GRUNTS','FLAG_HIDE_MAGMA_HIDEOUT_GRUNTS'):
                ordinary=True
            if name in INTERIORS:ordinary=True
            opening=ordinary
            if name in ('LittlerootTown','Route101'):
                opening=flag not in hidden and 'MAYS_HOUSE_TRUCK' not in flag and k!='VAR_' or k=='MOM'
            if k=='ITEM_BALL':
                title=o['script'].split('_')[-1].removeprefix('Item')
                title=re.sub(r'([a-z])([A-Z])',r'\1 \2',title)
                title=re.sub(r'^(TM|X|HP|PP)(?=[A-Z])',r'\1 ',title.rstrip('0123456789')).replace('Poke Ball','Poké Ball')
            x,y=stop
            if category=='people':title=names.label(name,o)
            cover=[]
            if category in ('people','pokemon'):
                block=ground.cell(x,y)
                if (block & 0xc00 and not fixed_stage_pose(name,o,x,y,block)) or (x,y) in warps:
                    raise ValueError((name,title,x,y,'blocked',hex(block)))
                # Fixed trainers can stand behind overhanging branches, not on
                # their trunks. Store the visible foreground over their feet.
                cover=ground.foreground(x,y,ground.elevation(x,y,o),w,16)
                checked+=1
            data[file].append(dict(asset=asset,x=x+dx,y=y+dy,w=w,h=h,frame=frame,flip=flip,title=title,ordinary=ordinary,opening=opening,kind=category,anim=anim))
            actor=data[file][-1]
            if story(name,o):actor['story']=True
            if k=='SS_TIDAL':actor['title']='S.S. Tidal'
            if k=='KYOGRE_ASLEEP':actor['title']='Kyogre'
            if k=='WINGULL' and o['flag'].endswith('_PEEKO'):actor.update(title='Peeko',dexSpecies='Wingull')
            if k=='BIRCHS_BAG':actor['title']='Professor Birch’s Bag'
            if o['script'].endswith('_RivalsPokeBall'):
                rival='May' if 'MaysHouse' in name else 'Brendan'
                actor['title']=rival+'’s Poké Ball'
                actor['dialogue']=[line.replace('MAY',rival.upper()) for line in names.conversation(name,o)]
            links=GIFT_SPECIES.get(o['script'])
            if links:actor['gifts']=links
            if o.get('local_id') in GIFTS:
                actor['title'],actor['dexSpecies']=GIFTS[o['local_id']]
            elif k=='ITEM_BALL' and title in ('Electrode','Voltorb'):
                actor['dexSpecies']=title
            if category=='people':
                intro=names.intro(name,o)
                if intro:data[file][-1]['intro']=intro
                else:
                    lines=names.conversation(name,o,optional=name in INTERIORS)
                    if lines:data[file][-1]['dialogue']=lines
            if cover:data[file][-1]['cover']=cover
            stats[category]+=1
for m in world['areas']+world['extra']:
    items=data[m['file']]
    items.sort(key=lambda i:i['y'])
    assert all(0<=i['x']*16<m['w'] and 0<=i['y']*16<m['h'] for i in items)
    for mode in ('opening','ordinary'):
        coords=[(i['x'],i['y']) for i in items if i[mode]]
        assert len(coords)==len(set(coords)),m["file"]
print(f'{checked} actors checked across {len(maps)} maps, {omitted} story alternatives omitted')
(out/'objects.json').write_text(json.dumps(data))
print(stats,errors)
assert not errors
