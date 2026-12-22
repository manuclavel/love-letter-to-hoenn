"""Build static atlas annotations from the pinned Emerald decompilation."""
from pathlib import Path
import json,re,struct,zlib,collections,sys
from cache import cache
from placements import position
from collision import Ground
root=Path(sys.argv[1]) if len(sys.argv)>1 else cache/'maps'
out=cache/'sprites'
out.mkdir(exist_ok=True)
def header(name):
    return (root/'src/data/object_events'/('object_event_'+name+'.h')).read_text()
ptr=dict(re.findall(r'\[OBJ_EVENT_GFX_(\w+)\]\s*=\s*&gObjectEventGraphicsInfo_(\w+)',header('graphics_info_pointers')))
infos=dict(re.findall(r'const struct ObjectEventGraphicsInfo gObjectEventGraphicsInfo_(\w+) = \{(.*?)\};',header('graphics_info'),re.S))
pics=dict(re.findall(r'sPicTable_(\w+)\[\] = \{\s*\w+\(gObjectEventPic_(\w+)',header('pic_tables')))
files=dict(re.findall(r'gObjectEventPic_(\w+)\[\] = INCGFX_U32\("graphics/object_events/pics/([^"]+)',header('graphics')))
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
    body=infos[ptr[k]]
    def field(name):return re.search(r'\.'+name+r'\s*=\s*(\w+)',body)[1]
    path=files[pics[field('images').removeprefix('sPicTable_')]]
    w,h=int(field('width')),int(field('height'))
    face=o['movement_type'].split('_')[-1]
    if k=='PROF_BIRCH' and 'BATTLE' in o['flag']:face='RIGHT'
    return path,w,h,{'LEFT':2,'RIGHT':2,'UP':1}.get(face,0),face=='RIGHT',field('anims')+':'+field('images')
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
            (out/asset).write_bytes(png)
            flag=o['flag']
            category=path.split('/')[0]
            title=path.split('/')[-1][:-4].replace('_',' ').title()
            if category=='berry_trees':title=berries[o['trainer_sight_or_berry_tree_id']].title()+' Berry'
            if k.startswith('VAR_'):title='May'
            if k=='PROF_BIRCH':title='Professor Birch'
            if k=='ZIGZAGOON_1':title='Zigzagoon';frame=1
            ordinary=flag not in hidden and not flag.startswith('FLAG_HIDE_') and k not in ('TRUCK','KECLEON_BRIDGE_SHADOW')
            if k=='FAT_MAN' and name=='LittlerootTown':ordinary=True
            if flag=='FLAG_HIDE_ROUTE_101_BOY':ordinary=True
            if k=='SS_TIDAL' and name=='FarawayIsland_Entrance':ordinary=True;title='S.S. Tidal'
            if name in ('NavelRock_Top','NavelRock_Bottom','FarawayIsland_Interior','BirthIsland_Exterior','SkyPillar_Top') and category=='pokemon':
                ordinary=True
                if k=='HOOH':title='Ho-Oh'
            opening=ordinary
            if name in ('LittlerootTown','Route101'):
                opening=flag not in hidden and 'MAYS_HOUSE_TRUCK' not in flag and k!='VAR_' or k=='MOM'
            if k=='ITEM_BALL':
                title=o['script'].split('_')[-1].removeprefix('Item')
                title=re.sub(r'([a-z])([A-Z])',r'\1 \2',title)
                title=re.sub(r'^(TM|X|HP|PP)(?=[A-Z])',r'\1 ',title.rstrip('0123456789')).replace('Poke Ball','Poké Ball')
            if o.get('trainer_type')=='TRAINER_TYPE_NORMAL' and o['script'].startswith('Route'):
                title+=' · '+o['script'].split('_')[-1]
            stop=position(name,o)
            if stop is None:
                omitted+=1
                continue
            x,y=stop
            cover=[]
            if category in ('people','pokemon'):
                block=ground.cell(x,y)
                if block & 0xc00 or (x,y) in warps:
                    raise ValueError((name,title,x,y,'blocked',hex(block)))
                # Fixed trainers can stand behind overhanging branches, not on
                # their trunks. Store the visible foreground over their feet.
                cover=ground.foreground(x,y,ground.elevation(x,y,o),w,16)
                checked+=1
            data[file].append(dict(asset=asset,x=x+dx,y=y+dy,w=w,h=h,frame=frame,flip=flip,title=title,ordinary=ordinary,opening=opening,kind=category,anim=anim))
            if cover:data[file][-1]['cover']=cover
            stats[category]+=1
for m in world['areas']+world['extra']:
    items=data[m['file']]
    items.sort(key=lambda i:i['y'])
    assert all(0<=i['x']*16<m['w'] and 0<=i['y']*16<m['h'] for i in items)
    for mode in ('opening','ordinary'):
        coords=[(i['x'],i['y']) for i in items if i[mode]]
        assert len(coords)==len(set(coords)),m['file']
print(f'{checked} actors checked across {len(maps)} maps, {omitted} story alternatives omitted')
(out/'objects.json').write_text(json.dumps(data))
print(stats,errors)
assert not errors
