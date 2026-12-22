import json
from pathlib import Path

world=json.loads(Path('data/world.json').read_text())
islands=json.loads(Path('data/islands.json').read_text())
assert all(any(m['file']==a['file'] for m in world['extra']) for a in islands), 'Rebuild world.json first'
maps={a['file']:[(a['file'],0,0)] for a in world['areas']+world['extra']}
maps.update(BattleFrontier=[('BattleFrontier_OutsideWest',0,0),('BattleFrontier_OutsideEast',56,0)],
 SafariZone=[('SafariZone_'+n,i%3*40,i//3*40) for i,n in enumerate('Northwest North Northeast Southwest South Southeast'.split())])
for f,n in zip(['MtChimney-Peak','MtPyre-Peak(1)','MtPyre-Peak(2)','SkyPillar(Exterior)','SouthernIsland-1','SouthernIsland-2'],
 ['MtChimney','MtPyre_Exterior','MtPyre_Summit','SkyPillar_Outside','SouthernIsland_Exterior','SouthernIsland_Interior']):
    maps[f]=[(n,0,0)]

def atlas_layout(name, m):
    # The coiled Rayquaza event precedes the damaged summit.
    return 'LAYOUT_SKY_PILLAR_TOP_CLEAN' if name=='SkyPillar_Top' else m['layout']
