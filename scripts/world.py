"""Rebuild the surface layout from a local pret/pokeemerald checkout."""
import csv, json, struct, itertools, sys, re
from pathlib import Path
from cache import cache
root=Path(sys.argv[1])/'data'
layouts={m['id']:m for m in json.loads((root/'layouts/layouts.json').read_text())['layouts']}
a={m['id']:m for m in (json.loads(f.read_text()) for f in (root/'maps').glob('*/map.json'))}
music={(t['location'],t['area']):t['archive_id'] for t in csv.DictReader(open('data/locations.csv')) if t['game']=='E'}
def dimensions(name):
    with (cache/'maps'/(name+'.png')).open('rb') as f:
        return struct.unpack('>II',f.read(24)[16:])
def size(k):
    m=a[k]
    l=layouts[m['layout']]
    w,h=dimensions(m['name'])
    assert (w,h)==(l['width']*16,l['height']*16) or (k=='MAP_ROUTE103' and (w,h)==(1280,320))
    return w,h
q=['MAP_LITTLEROOT_TOWN']
pos={q[0]:(0,0)}
links=set()
for n in q:
    x,y=pos[n];w,h=size(n)
    for c in a[n]['connections'] or []:
        k=c['map'];d=c['direction'];o=c['offset']*16
        if d not in ('up','down','right','left'):continue
        W,H=size(k)
        p={'up':(x+o,y-H),'down':(x+o,y+h),'left':(x-W,y+o),'right':(x+w,y+o)}[d]
        if k not in pos:pos[k]=p;q.append(k)
        assert p==pos[k],(n,k,p,pos[k])
        links.add(tuple(sorted((n,k))))
left=min(x for x,y in pos.values());top=min(y for x,y in pos.values())
areas=[]
for k in q:
    x,y=pos[k];w,h=size(k)
    file=a[k]['name']
    name=re.sub(r'([a-z])([A-Z0-9])',r'\1 \2',file)
    key=music[file,'x < 24' if file=='Route118' else 'default']
    areas.append(dict(file=file,name=name,x=x-left,y=y-top,w=w,h=h,key=key))
joins=[]
for u,v in itertools.combinations(range(len(q)),2):
    b,c=areas[u],areas[v]
    x=max(b['x'],c['x']);y=max(b['y'],c['y'])
    w=min(t['x']+t['w'] for t in (b,c))-x
    h=min(t['y']+t['h'] for t in (b,c))-y
    assert min(w,h)<=0
    if tuple(sorted((q[u],q[v]))) in links:
        assert min(w,h)==0 and max(w,h)>0
        joins.append([x,y,w,h,b['name'],c['name']])
extra=[]
for file,loc,name in [
 ('SootopolisCity','SootopolisCity','Sootopolis City'),
 ('BattleFrontier','BattleFrontier_OutsideEast','Battle Frontier'),
 ('SafariZone','SafariZone_South','Safari Zone'),
 ('PetalburgWoods','PetalburgWoods','Petalburg Woods'),
 ('JaggedPass','JaggedPass','Jagged Pass'),
 ('MtChimney-Peak','MtChimney','Mt. Chimney'),
 ('MtPyre-Peak(1)','MtPyre_Exterior','Mt. Pyre exterior'),
 ('MtPyre-Peak(2)','MtPyre_Summit','Mt. Pyre summit'),
 ('SkyPillar(Exterior)','SkyPillar_Outside','Sky Pillar exterior'),
 ('SouthernIsland-1','SouthernIsland_Exterior','Southern Island exterior'),
 ('SouthernIsland-2','SouthernIsland_Interior','Southern Island interior')]:
    if file=='PetalburgWoods':
        layout=layouts[a['MAP_PETALBURG_WOODS']['layout']]
        w,h=layout['width']*16,layout['height']*16
    else:
        w,h=dimensions(file)
    extra.append(dict(file=file,name=name,x=0,y=0,w=w,h=h,key=music[loc,'default']))
# Atlas destinations that open directly at the corresponding field entrance.
# Keep Emerald's filenames for animation, encounter and movement lookups.
sites=[
    ('RusturfTunnel','Rusturf Tunnel'),
    ('MeteorFalls_1F_1R','Meteor Falls'),
    ('FieryPath','Fiery Path'),
    ('GraniteCave_1F','Granite Cave'),
    ('ShoalCave_LowTideEntranceRoom','Shoal Cave'),
    ('ShoalCave_HighTideEntranceRoom','Shoal Cave (High Tide)'),
    ('ScorchedSlab','Scorched Slab'),
    ('ArtisanCave_1F','Artisan Cave'),
    ('ArtisanCave_B1F','Artisan Cave (B1F)'),
    ('DesertRuins','Desert Ruins'),
    ('IslandCave','Island Cave'),
    ('AncientTomb','Ancient Tomb'),
    ('LilycoveCity_DepartmentStoreRooftop','Lilycove Rooftop'),
    ('TrainerHill_Roof','Trainer Hill Roof'),
    ('NewMauville_Inside','New Mauville'),
    ('TerraCave_End','Terra Cave'),
    ('TerraCave_Entrance','Terra Cave · Entrance'),
    ('MarineCave_End','Marine Cave'),
    ('MarineCave_Entrance','Marine Cave · Entrance'),
    ('Underwater_MarineCave','Marine Cave · Underwater'),
    ('AquaHideout_1F','Team Aqua Hideout'),
    ('AquaHideout_B1F','Team Aqua Hideout · B1F'),
    ('AquaHideout_B2F','Team Aqua Hideout · B2F'),
    ('MagmaHideout_1F','Team Magma Hideout'),
    *[(f'MagmaHideout_{floor}F_{room}R',f'Team Magma Hideout · {floor}F room {room}')
      for floor in (2,3) for room in (1,2,3)],
    ('MagmaHideout_4F','Team Magma Hideout · 4F'),
]
# Additional chambers behind existing exterior entrances.
chambers=[
 ('MeteorFalls_1F_2R','Meteor Falls · 1F room 2'),
 ('MeteorFalls_B1F_1R','Meteor Falls · B1F room 1'),
 ('MeteorFalls_B1F_2R','Meteor Falls · B1F room 2'),
 ('MeteorFalls_StevensCave','Meteor Falls · Steven'),
 ('GraniteCave_B1F','Granite Cave · B1F'),
 ('GraniteCave_B2F','Granite Cave · B2F'),
 ('GraniteCave_StevensRoom','Granite Cave · Steven'),
 ('ShoalCave_HighTideInnerRoom','Shoal Cave · Inner (High Tide)'),
 *[('ShoalCave_LowTide'+room+'Room','Shoal Cave · '+room) for room in ('Inner','Stairs','Lower','Ice')],
 ('SeafloorCavern_Entrance','Seafloor Cavern'),
 *[(f'SeafloorCavern_Room{i}',f'Seafloor Cavern · Room {i}') for i in range(1,10)],
 ('Underwater_SeafloorCavern','Seafloor Cavern · Underwater'),
]
from dive import rooms as dive_rooms, compile_pools
chambers.extend(dive_rooms)
sites.extend(chambers)
from buildings import buildings
fronts=buildings(areas+[extra[0]],a)
indoor={file:'cave' for file,_ in chambers}
for front in fronts:
    for i,room in enumerate(front['rooms']):
        name=front['label']
        if i:name+=' · '+{'Route114_FossilManiacsTunnel':'Tunnel','DesertUnderpass':'Desert Underpass'}.get(room,room.split('_')[-1])
        sites.append((room,name))
        indoor[room]='cave' if front['cave'] else 'building'
for file,name in sites:
    layout=layouts[next(m['layout'] for m in a.values() if m['name']==file)]
    extra.append(dict(file=file,name=name,x=0,y=0,w=layout['width']*16,h=layout['height']*16,
                      key=music[file,'default'],site=True))
    if file in indoor:extra[-1]['indoor']=indoor[file]
# Petalburg's nine rooms share a 9x112 layout, separated by five
# blank rows each. The warp table (zero-based destinations) defines
# which of the adjacent doors can be taken from each room.
gym=next(entry for entry in extra if entry['file']=='PetalburgCity_Gym')
warps=a['MAP_PETALBURG_CITY_GYM']['warp_events']
gym['rooms']=[]
for i,label in enumerate(('Norman','Strength','One-Hit KO','Confusion','Defense',
                          'Recovery','Speed','Accuracy','Entrance')):
    doors=[]
    for event in warps:
        if event['y']//13!=i or event['dest_map']!='MAP_PETALBURG_CITY_GYM':continue
        target=warps[int(event['dest_warp_id'])]['y']//13
        doors.append([event['x'],event['y']%13,target])
    gym['rooms'].append(dict(label=label,doors=doors))

extra.extend(dict(x=0,y=0,**a) for a in json.loads(Path('data/islands.json').read_text()))
deck=next(e for e in extra if e['file']=='AbandonedShip_Deck')
deck.pop('regionalOnly',None)
deck.update(site=True,indoor='cave')
compile_pools(root.parent,areas+extra,a,layouts)

# Store only transitions supported by the atlas. The coordinates refer to
# the unscaled metatile grid, including the exit tiles at the bottom edge.
from collision import Ground
by_name={m['name']:m for m in a.values()}
interiors={e['file'] for e in extra if e.get('site')}
outside={e['file'] for e in areas}|{'SootopolisCity','JaggedPass','BattleFrontier_OutsideEast',
    'BattleFrontier_OutsideWest','NewMauville_Entrance','SafariZone_South','Dynamic'}
for entry in extra:
    file=entry['file']
    if file not in interiors:continue
    links=[]
    # High tide is a layout swap. The lower passages are flooded.
    source=file.replace('ShoalCave_High','ShoalCave_Low')
    ground=Ground(root.parent,layouts[by_name[source]['layout']])
    for warp in by_name[source]['warp_events']:
        x,y=warp['x'],warp['y']
        if not (0<=x<ground.w and 0<=y<ground.h):continue
        # MB_NON_ANIMATED_DOOR includes a wall opening above the landing.
        wall=(ground.attributes(ground.cell(x,y))&255)==0x60
        dest=a.get(warp['dest_map'],{}).get('name','Dynamic')
        if file.startswith('ShoalCave_High') and dest.startswith('ShoalCave_'):
            dest=dest.replace('LowTide','HighTide')
        if dest==file and file in ('AncientTomb','IslandCave','DesertRuins'):
            entry['rooms']=[dict(label='Inner chamber',top=0,height=15,doors=[[8,11,1]]),
                            dict(label='Entrance',top=18,height=15,doors=[[8,2,0]])]
            continue
        if file=='SeafloorCavern_Entrance' and dest=='Underwater_Route128':
            continue  # The entire pool uses the scripted dive warp instead.
        if file.startswith('AbandonedShip_') and y>0 and 'Corridors' in file and dest.startswith('AbandonedShip_Room'):
            wall=True
        if file=='AbandonedShip_HiddenFloorCorridors':wall=True
        if dest==file:
            if file=='PetalburgCity_Gym':continue  # already split above
            pad=by_name[file]['warp_events'][int(warp['dest_warp_id'])]
            links.append([warp['x'],warp['y'],dest,pad['x'],pad['y']])
        elif dest in outside or dest in interiors:
            links.append([x,y,dest if dest in interiors else 'Outside'])
            if dest in interiors and dest==a.get(warp['dest_map'],{}).get('name'):
                targets=by_name[dest]['warp_events']
                i=int(warp['dest_warp_id'])
                if 0<=i<len(targets):links[-1].extend([targets[i]['x'],targets[i]['y']])
            if wall:entry.setdefault('openings',[]).append([x,y])
    # The unblocked northern/southern seam is a real underwater connection.
    if file in ('Underwater_Route127','Underwater_Route128'):
        south=file.endswith('127')
        dest='Underwater_Route128' if south else 'Underwater_Route127'
        y=ground.h-1 if south else 0
        other=layouts[by_name[dest]['layout']]
        for x in range(ground.w):
            if not ground.cell(x,y)&0xc00:
                links.append([x,y,dest,x,0 if south else other['height']-1])
    if links:entry['passages']=links

# Resolve Emerald's repeating border to pixels already in the room PNG.
# A few outdoor captures have atlas aliases or a cropped origin.
from collections import Counter
aliases={'SouthernIsland-2':'SouthernIsland_Interior','MtPyre-Peak(2)':'MtPyre_Summit',
         'MtPyre-Peak(1)':'MtPyre_Exterior','MtChimney-Peak':'MtChimney'}
sea_edges={'BirthIsland_Exterior','FarawayIsland_Entrance','NavelRock_Exterior',
           'SouthernIsland-1','SkyPillar(Exterior)','AbandonedShip_Deck','BattleFrontier'}
for entry in extra:
    file=entry['file']
    if file in sea_edges:
        entry['border']='sea'
        continue
    if file=='SafariZone':
        entry['border']=[0,0,16]
        continue
    layout=layouts[by_name[aliases.get(file,file)]['layout']]
    ground=Ground(root.parent,layout)
    ids=[cell&1023 for cell in ground.cells]
    edge=[i&1023 for i, in struct.iter_unpack('<H',(root.parent/layout['border_filepath']).read_bytes())]
    size=1 if len(set(edge))==1 else 2
    # In enclosed buildings the original border is often a blank black
    # tile. Use a shaded floor material behind the walls in those rooms.
    shade=(file.startswith('AbandonedShip_') and 'Underwater' not in file) or entry.get('indoor')=='building' or file.startswith(('AquaHideout','NewMauville','MirageTower'))
    if shade or edge[0] not in ids or file.startswith(('Underwater_', 'AbandonedShip_')):
        floors=Counter(c&1023 for c in ground.cells if not c&0xc00 and c&1023!=edge[0])
        tile=floors.most_common(1)[0][0]
        index=ids.index(tile)
        size=1
    else:
        index=next(i for i,t in enumerate(ids) if t==edge[0] and (size==1 or
                   ids[i:i+2]+ids[i+ground.w:i+ground.w+2]==edge))
    entry['border']=[16*(index%ground.w),16*(index//ground.w),16*size]
    if shade:entry['shadeBorder']=True
print(len(areas),len(joins),len(extra))
Path('data/world.json').write_text(json.dumps(dict(areas=areas,fronts=fronts,joins=joins,extra=extra,east=music['Route118','x >= 24'],desert=music['Route111','sandstorm']),indent=2)+'\n')
