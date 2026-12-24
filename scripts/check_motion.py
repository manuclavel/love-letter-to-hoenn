"""Verify every home and every reachable step on the source layouts."""
import json
from atlas_maps import atlas_layout
from motion import root, layouts, maps, objects, vectors, build
from placements import position, fixed_stage_pose
from collision import Ground

routes=json.load(open('data/motion.json'))
assert routes.keys()==maps.keys()
steps=walkers=homes=positions=covered=0
for file,parts in maps.items():
    expected={}
    for name,ox,oy in parts:
        m=json.loads((root/'data/maps'/name/'map.json').read_text())
        ground=Ground(root,layouts[atlas_layout(name,m)])
        expected.update(build(name,ox,oy,objects[file]))
        warps={(o['x'],o['y']) for o in m['warp_events']}
        taken=warps|{(o['x']-ox,o['y']-oy) for o in objects[file]}
        owners={}
        for actor in objects[file]:
            if actor['kind'] not in ('people','pokemon'):continue
            X,Y=actor['x'],actor['y']
            x,y=X-ox,Y-oy
            if not (0<=x<ground.w and 0<=y<ground.h):continue
            homes+=1
            key=f'{X},{Y}'
            events=[e for e in m['object_events'] if position(name,e)==(x,y)]
            assert events and (x,y) not in warps,(name,key)
            block=ground.cell(x,y)
            if block&0xc00:
                assert key not in routes[file] and len(events)==1 and fixed_stage_pose(name,events[0],x,y,block),(name,key)
            mask=actor.get('cover',[])
            covered+=bool(mask)
            assert any(ground.foreground(x,y,ground.elevation(x,y,e),actor['w'],16)==mask
                       for e in events),(name,key,'stale foreground')
            r=routes[file].get(key)
            if not r:continue
            assert len(events)==1,(name,key)
            source=events[0]
            assert source['movement_type']=='MOVEMENT_TYPE_'+r['move']
            graph=r['graph']
            if not graph:continue
            assert graph['0,0'] and not mask,(file,key)
            walkers+=1
            elevation=ground.elevation(x,y,source)
            pending=['0,0']
            visited=set()
            while pending:
                node=pending.pop()
                if node in visited:continue
                visited.add(node)
                positions+=1
                i,j=map(int,node.split(','))
                u,v=x+i,y+j
                where=(file,key,node)
                assert abs(i)<=max(1,source['movement_range_x']) and abs(j)<=max(1,source['movement_range_y']),where
                assert not (i or j) or (u,v) not in taken,where
                assert owners.setdefault((u,v),key)==key,where
                cell=ground.cell(u,v)
                assert not cell&0xc00 and not ground.foreground(u,v,elevation,actor['w'],16),where
                for d in graph[node]:
                    dx,dy=vectors[d]
                    dest=f'{i+dx},{j+dy}'
                    assert d in r['dirs'] and dict(U='D',D='U',R='L',L='R')[d] in graph[dest],where
                    assert ground.can_step(cell,ground.cell(u+dx,v+dy),d,elevation),where
                    pending.append(dest)
                    steps+=1
            assert visited==graph.keys(),(file,key)
    assert routes[file]==expected,(file,'regenerate motion.json')

assert homes==sum(o['kind'] in ('people','pokemon') for group in objects.values() for o in group)
# Mossdeep Boy 2 used to step south onto passable, canopy-covered blocks.
assert set(routes['MossdeepCity']['23,13']['graph'])=={'0,0','0,-1','-1,0','-1,-1'}
print(f'{homes} homes ({covered} behind foreground), {walkers} walkers, {positions} walking positions, '
      f'{steps} directed edges verified across {len(routes)} maps')
