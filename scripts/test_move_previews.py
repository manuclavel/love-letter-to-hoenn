import sys,zlib,struct,hashlib,subprocess
from pathlib import Path
from move_service import frames,MOVE_IDS,SCENES
from collections import Counter
from cache import cache
import json

data=json.loads((cache/'pokedex/moves.json').read_text())
assert len(data['mons'])==386 and len(data['moves'])==354
assert {m['id'] for m in data['moves'].values() if m['preview']}==set(MOVE_IDS)
pairs=[m['preview'] for m in data['moves'].values()]
assert len({target for _,target,_ in pairs})==354
assert all(user!=target for user,target,_ in pairs)
order=sorted(data['moves'].values(),key=lambda m:(m['type'],m['name']))
venues=[m['preview'][2] for m in order]
counts=Counter(venues)
assert set(counts)==set(SCENES)
assert max(counts.values())-min(counts.values())<=1
assert all(a!=b for a,b in zip(venues,venues[1:]))
backgrounds={}
def verify(raw,venue=None):
    buf=zlib.decompress(raw)
    n,hz,sr=struct.unpack_from('<Idd',buf)
    assert 60<=n<4000 and 59<hz<60
    pcm=buf[20+n*76800:]
    assert abs(len(pcm)/4/sr-n/hz)<.05 and any(pcm)
    def frame(i):
        return buf[20+i*76800:20+(i+1)*76800]
    assert len({hashlib.sha256(frame(i)).digest() for i in range(0,n,3)})>8
    if venue is not None:
        # First frame, upper right, clear of singles and doubles sprites and HUDs.
        opening=frame(0)
        strip=b''.join(opening[y*480+464:y*480+480] for y in range(62))
        assert backgrounds.setdefault(venue,strip)==strip,venue
    return frame(n-2)
for m in order:
    k=m['id']
    verify((cache/f'pokedex/move-{k}.bin').read_bytes(),m['preview'][2])
assert len(set(backgrounds.values()))==len(SCENES)
print('354 previews verified')
if '--reactions' in sys.argv:
    # Flags are set by the original controller commands, not by move metadata.
    expected={'TAIL_WHIP':0x4a0080,'GROWL':0x80,'LEER':0x80,'SAND_ATTACK':0x80,
              'SWORDS_DANCE':0x80,'FOCUS_PUNCH':0x80000020,'TACKLE':0x20,'THUNDER_WAVE':0x40,'DIG':0x220,
              'SURF':0x40a000,'EARTHQUAKE':0x40e000,'BLIZZARD':0x40a000,
              'FUTURE_SIGHT':0x1a02020,'DOOM_DESIRE':0x1a02020,
              'WISH':0x1000000,'YAWN':0x1020040,'PERISH_SONG':0x2000000,
              'SANDSTORM':0x902020,'HAIL':0x902020,'RAIN_DANCE':0x900000,
              'SUNNY_DAY':0x900000,'FOLLOW_ME':0x4401000,'HELPING_HAND':0x4400410,'BATON_PASS':0x810}
    for key,mask in expected.items():
        m=data['moves'][key]
        a,b,env=m['preview']
        args=(m['id'],data['mons'][a][2],data['mons'][b][2],env,0)
        for seed in range(12):
            trace=subprocess.run([sys.executable,str(Path(__file__).with_name('move_render.py')),
                                  *map(str,args[:4]),str(seed<<4),'--trace'],capture_output=True,timeout=60)
            if trace.returncode!=3:
                break
        trace.check_returncode()
        events=int(trace.stderr.split()[-2],16)
        assert events & 0x40000010 == 0x40000010 and events & mask == mask, (key,hex(events))
        # Compare every image. PCM can differ slightly between native builds.
        live=zlib.decompress(trace.stdout)
        saved=zlib.decompress((cache/f"pokedex/move-{m['id']}.bin").read_bytes())
        end=20+struct.unpack_from('<I',live)[0]*76800
        assert live[:end]==saved[:end],key
    print('Native reactions and corresponding saved clips verified')
if '--scenes' in sys.argv:
    seen=set()
    for v in SCENES:
        f=verify(frames((85,338,310,v,0)))
        seen.add(hashlib.sha256(f).digest())
        print(v,len(seen),flush=True)
    shiny={verify(frames((85,338,310,0,i))) for i in range(4)}
    assert len(shiny)==4
    assert len(seen)==len(SCENES)
    print(len(seen),'distinct environments, 4 palette combinations')
