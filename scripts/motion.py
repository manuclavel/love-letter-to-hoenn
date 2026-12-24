"""Export local movement graphs. Coordinates are relative to each actor's home."""
import json, sys
from pathlib import Path
from collections import Counter, deque
from cache import cache
from atlas_maps import atlas_layout, maps
from placements import position, INTERIORS
from collision import Ground

root=Path(sys.argv[1]) if len(sys.argv)>1 else cache/'maps'
layouts={l['id']:l for l in json.loads((root/'data/layouts/layouts.json').read_text())['layouts']}
objects=json.loads((cache/'sprites/objects.json').read_text())
vectors={'U':(0,-1),'R':(1,0),'D':(0,1),'L':(-1,0)}

def pattern(move):
    dirs=''.join(word[0] for word in move.split('_') if word in ('LEFT','RIGHT','UP','DOWN'))
    if move.startswith('WANDER'):return 'wander',dirs or 'URDL'
    if move.startswith('ROTATE'):return 'rotate','URDL' if move.endswith('_CLOCKWISE') else 'ULDR'
    if move=='LOOK_AROUND':return 'turn','URDL'
    if move.startswith('FACE_') and len(dirs)>1:return 'turn',dirs
    if '_IN_PLACE_' in move:return 'step',dirs
    if move.startswith('WALK_'):return 'sequence' if 'SEQUENCE' in move else 'patrol',dirs
    return None,''

def build(name,ox,oy,actors,*,map_data=None,walkable=None):
    m=map_data if map_data is not None else json.loads((root/'data/maps'/name/'map.json').read_text())
    layout=layouts[atlas_layout(name,m)]
    ground=Ground(root,layout)
    taken={(e['x'],e['y']) for e in m['object_events']+m['warp_events']}
    taken.update(stop for e in m['object_events'] if (stop:=position(name,e)) is not None)
    # Trucks and ships occupy more than their center tile.
    for obj in actors:
        if obj['kind'] not in ('people','pokemon'):
            radius=(obj['w']+15)//32
            taken.update((obj['x']-ox+i,obj['y']-oy) for i in range(-radius,radius+1))
    result={}
    for e in m['object_events']:
        move=e['movement_type'].removeprefix('MOVEMENT_TYPE_')
        mode,dirs=pattern(move)
        stop=position(name,e)
        if not mode or stop is None:continue
        x,y=stop
        matches=[a for a in actors if (a['x'],a['y'])==(x+ox,y+oy) and a['kind'] in ('people','pokemon')]
        if len(matches)!=1:continue
        actor=matches[0]
        if actor['title'] in ('Professor Birch','Zigzagoon') and name=='Route101':continue
        graph={}
        if mode in ('wander','patrol','sequence'):
            # Patrols return at home. A four-leg sequence stays on the
            # side of each axis specified by its first horizontal/vertical leg.
            elevation=ground.elevation(x,y,e)
            if ground.foreground(x,y,elevation,actor['w'],16):
                # Retain the native foreground mask for seated indoor
                # actors rather than carrying it along with a walk.
                if name in INTERIORS:continue
                raise ValueError((name,stop,'walker starts behind foreground'))
            horizontal=next((vectors[d][0] for d in dirs if vectors[d][0]),0)
            vertical=next((vectors[d][1] for d in dirs if vectors[d][1]),0)
            queue=deque([(0,0)])
            while queue:
                i,j=queue.popleft()
                key=f'{i},{j}'
                if key in graph:continue
                graph[key]=''
                for d in dirs:
                    dx,dy=vectors[d]
                    a,b=i+dx,j+dy
                    if mode in ('patrol','sequence') and (a*horizontal<0 or b*vertical<0):continue
                    u,v=x+a,y+b
                    if abs(a)>(e['movement_range_x'] or 1) or abs(b)>(e['movement_range_y'] or 1):continue
                    if (u,v) in taken and (a,b)!=(0,0):continue
                    if walkable is not None and (u,v) not in walkable:continue
                    src,dst=ground.cell(x+i,y+j),ground.cell(u,v)
                    if not ground.can_step(src,dst,d,elevation):continue
                    # A collision-free block may still be under a canopy.
                    # Keep the entire walking footprint clear, including bikes.
                    if ground.foreground(u,v,elevation,actor['w'],16):continue
                    graph[key]+=d
                    queue.append((a,b))
            taken.update((x+i,y+j) for i,j in (map(int,k.split(',')) for k in graph))
        # Six Wingull share the small Route 119 house. Once neighboring
        # walks are reserved, the one by the table has no free step.
        if name in INTERIORS and graph and not graph['0,0']:continue
        result[f'{x+ox},{y+oy}']=dict(mode=mode,dirs=dirs,move=move,graph=graph)
    return result

if __name__=='__main__':
    routes={f:{} for f in maps}
    for f,parts in maps.items():
        for name,ox,oy in parts:
            routes[f].update(build(name,ox,oy,objects[f]))
    Path('data/motion.json').write_text(json.dumps(routes,indent=1)+'\n')
    print(Counter(r['mode'] for group in routes.values() for r in group.values()))
    print('Maps with motion:',sum(bool(g) for g in routes.values()))
