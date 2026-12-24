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
extra.extend(dict(x=0,y=0,**a) for a in json.loads(Path('data/islands.json').read_text()))
print(len(areas),len(joins),len(extra))
Path('data/world.json').write_text(json.dumps(dict(areas=areas,joins=joins,extra=extra,east=music['Route118','x >= 24'],desert=music['Route111','sandstorm']),indent=2)+'\n')
