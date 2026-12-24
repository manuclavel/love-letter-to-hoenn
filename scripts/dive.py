"""Compile dive pools from Emerald behaviors, map connections and scripted warps."""
import re
from itertools import groupby
from collision import Ground

ship_rooms = {
    'Deck':'Deck', 'Corridors_1F':'1F corridors', 'Rooms_1F':'1F cabins',
    'Rooms2_1F':'1F west cabins', 'CaptainsOffice':'Captain’s office',
    'Corridors_B1F':'B1F corridors', 'Room_B1F':'Storage room',
    'Rooms_B1F':'B1F cabins', 'Rooms2_B1F':'B1F west cabins',
    'Underwater2':'Submerged cabins', 'Underwater1':'Submerged passage',
    'HiddenFloorCorridors':'Hidden corridor', 'HiddenFloorRooms':'Hidden cabins'
}
rooms = [('AbandonedShip_'+key, 'Abandoned Ship · '+title)
         for key,title in ship_rooms.items() if key!='Deck']
rooms += [('Underwater_Route'+str(n),'Underwater · Route '+str(n))
          for n in (105,124,125,126,127,128,129,134)]
rooms += [('Underwater_SootopolisCity','Sootopolis · Underwater'),
          ('Underwater_SealedChamber','Sealed Chamber · Underwater'),
          ('SealedChamber_OuterRoom','Sealed Chamber'),
          ('SealedChamber_InnerRoom','Sealed Chamber · Inner room')]

def compile_pools(root, entries, maps, layouts):
    names=re.findall(r'^\s*(MB_\w+)',(root/'include/constants/metatile_behaviors.h').read_text(),re.M)
    by_name={m['name']:m for m in maps.values()}
    for entry in entries:
        file=entry['file']
        if file not in by_name:continue
        m=by_name[file]
        links=m['connections'] or []
        link=next((c for c in links if c['direction'] in ('dive','emerge')),None)
        script=(root/'data/maps'/file/'scripts.inc').read_text()
        warps=re.findall(r'\bsetdivewarp (MAP_\w+), (\d+), (\d+)',script)
        if not (link or warps):continue
        underwater=m['map_type']=='MAP_TYPE_UNDERWATER'
        ground=Ground(root,layouts[m['layout']])
        def eligible(cell):
            if cell&0xc00:return False
            behavior=names[ground.attributes(cell)&255]
            if underwater:
                return behavior in ('MB_NORMAL','MB_SEAWEED','MB_DEEP_WATER')
            return behavior in ('MB_INTERIOR_DEEP_WATER','MB_DEEP_WATER','MB_SOOTOPOLIS_DEEP_WATER')
        # Horizontal runs keep large ocean trenches out of the DOM.
        runs=[]
        for y in range(ground.h):
            xs=[x for x in range(ground.w) if eligible(ground.cell(x,y))]
            for _,group in groupby(enumerate(xs),lambda pair:pair[1]-pair[0]):
                row=list(group)
                runs.append(f'{y},{row[0][1]},{row[-1][1]}')
        if not runs:continue
        if link:
            target=[maps[link['map']]['name']]
        else:
            dest,x,y=warps[0]
            target=[maps[dest]['name'],int(x),int(y)]
        pool=dict(runs=';'.join(runs),target=target,surface=underwater)
        if file=='Underwater_SealedChamber':
            # Only the square directly in front of the inscription goes up.
            dest,x,y=warps[1]
            pool['special']=[12,44,maps[dest]['name'],int(x),int(y)]
        entry['pool']=pool
