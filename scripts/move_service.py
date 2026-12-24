"""Native Emerald move demonstrations for the loopback preview."""
import re
import random
import subprocess
import sys
import threading
from functools import lru_cache
from pathlib import Path

MOVE_IDS=range(1,355)
SCENES=range(19)
worker=threading.BoundedSemaphore(2)

@lru_cache(maxsize=12)
def frames(args):
    with worker:
        # A miss is a valid battle outcome but not a demonstration. Try
        # alternate native RNG seeds, never add effects to the rendered frames.
        command=[sys.executable,str(Path(__file__).with_name('move_render.py')),*map(str,args[:4])]
        for seed in range(12):
            result=subprocess.run([*command,str(args[4] | (seed << 4))],
                                  stdout=subprocess.PIPE,timeout=60)
            if result.returncode!=3:
                result.check_returncode()
                return result.stdout
        raise RuntimeError(f"No successful native battle for move {args[0]}")

def preview(http):
    match=re.fullmatch(r'/move-preview/(\d{1,3})/(\d{1,3})/(\d{1,3})/(\d{1,2})/([0-3])',http.path)
    if not match or http.headers.get('Sec-Fetch-Site') not in ('same-origin','none',None):
        return http.send_error(404)
    args=tuple(map(int,match.groups()))
    if args[0] not in MOVE_IDS or not all(1<=n<=251 or 277<=n<=411 for n in args[1:3]) or args[3] not in SCENES:
        return http.send_error(400)
    try:
        data=frames(args)
    except (RuntimeError, subprocess.SubprocessError):
        return http.send_error(503)
    http.send_response(200)
    http.send_header('Content-Type','application/octet-stream')
    http.send_header('Content-Length',str(len(data)))
    http.send_header('Cache-Control','private, max-age=3600')
    http.end_headers()
    try:
        http.wfile.write(data)
    except (BrokenPipeError,ConnectionResetError):
        pass

def complete_presets(data):
    specials={'STRUGGLE':'MAGIKARP','NIGHTMARE':'GENGAR','BLAST_BURN':'CHARIZARD',
              'HYDRO_CANNON':'BLASTOISE','FRENZY_PLANT':'VENUSAUR','CURSE':'GENGAR'}
    # Stable across builds, with a different opponent in every capture.
    foes=sorted(data['mons'])
    random.Random('Hoenn Move Dex').shuffle(foes)
    # One shuffled set of native scenes at a time in Battle list order.
    # An independent seed keeps the previous opponent assignments intact.
    rng=random.Random('Hoenn battle environments')
    scenes={}
    deck=[]
    previous=None
    for m in sorted(data['moves'].values(),key=lambda row:(row['type'],row['name'])):
        if not deck:
            deck=list(SCENES)
            rng.shuffle(deck)
            if deck[-1]==previous:
                deck[-1],deck[0]=deck[0],deck[-1]
        previous=deck.pop()
        scenes[m['id']]=previous
    for m in sorted(data['moves'].values(),key=lambda row:row['id']):
        if m['preview']:
            user=m['preview'][0]
        else:
            learners=m['learn']
            user=specials.get(m['key']) or next((k for k,method in learners if str(method).isdigit()),learners[0][0])
        if foes[-1]==user:
            foes[-1],foes[-2]=foes[-2],foes[-1]
        m['preview']=[user,foes.pop(),scenes[m['id']]]

    # Avoid immunities in this particular shuffle. Swap with self-targeted
    # effects so the list still uses every chosen opponent exactly once.
    moves=data['moves']
    for attack,buff in [('POISON_POWDER','SWORDS_DANCE'),('THUNDER_SHOCK','GROWTH'),
                        ('BONE_CLUB','DOUBLE_TEAM'),('PSYWAVE','HARDEN'),
                        ('FACADE','AGILITY'),('SUPERPOWER','DEFENSE_CURL'),
                        ('SAND_TOMB','IRON_DEFENSE')]:
        a,b=moves[attack]['preview'],moves[buff]['preview']
        a[1],b[1]=b[1],a[1]
    # Water-type Staryu needs a non-water environment to demonstrate Camouflage.
    a,b=moves['CAMOUFLAGE']['preview'],moves['DEFENSE_CURL']['preview']
    a[2],b[2]=b[2],a[2]
