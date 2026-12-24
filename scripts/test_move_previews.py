import sys,zlib,struct,hashlib
from pathlib import Path
from move_service import frames,PILOTS
from cache import cache
import json

data=json.loads((cache/'pokedex/moves.json').read_text())
assert len(data['mons'])==386 and len(data['moves'])==354
assert {m['id'] for m in data['moves'].values() if m['preview']}==set(PILOTS)
def verify(raw):
    buf=zlib.decompress(raw)
    n,hz,sr=struct.unpack_from('<Idd',buf)
    assert 60<=n<1000 and 59<hz<60
    pcm=buf[20+n*76800:]
    assert abs(len(pcm)/4/sr-n/hz)<.05 and any(pcm)
    def frame(i):
        return buf[20+i*76800:20+(i+1)*76800]
    assert len({hashlib.sha256(frame(i)).digest() for i in range(0,n,3)})>8
    return frame(n-2)
for k in PILOTS:
    verify((cache/f'pokedex/move-{k}.bin').read_bytes())
print('Ten previews verified')
if '--scenes' in sys.argv:
    seen=set()
    for v in range(19):
        f=verify(frames((85,338,310,v,0)))
        seen.add(hashlib.sha256(f).digest())
        print(v,len(seen),flush=True)
    shiny={verify(frames((85,338,310,0,i))) for i in range(4)}
    assert len(shiny)==4
    assert len(seen)==19
    print(len(seen),'distinct environments, 4 palette combinations')
