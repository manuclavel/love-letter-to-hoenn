import csv, subprocess, hashlib, urllib.parse, concurrent.futures
from pathlib import Path
cache = Path.home()/'Library/Caches/love-letter-to-hoenn'
cache.mkdir(parents=True,exist_ok=True)

# The two FireRed/LeafGreen recordings used on Emerald's Navel Rock.
NAVEL_ROCK={'FRLG-1-30','FRLG-1-61'}

def recordings():
    with open('data/tracks.csv') as rows:
        yield from csv.DictReader(rows)
    with open('data/supplement.csv') as rows:
        for t in csv.DictReader(rows):
            if t['archive_id'] in NAVEL_ROCK:
                # The verified FLACs both credit Go Ichinose as artist.
                yield dict(t,artist='Go Ichinose')

def fetch(t):
    path=cache/(t['archive_id']+'.flac')
    if not path.exists() or hashlib.sha1(path.read_bytes()).hexdigest()!=t['sha1']:
        item='pkmn-frlg-soundtrack' if t['archive_id'] in NAVEL_ROCK else 'pkmn-rse-soundtrack'
        url=f'https://archive.org/download/{item}/'+urllib.parse.quote(t['flac_path'])
        tmp=path.with_suffix('.part')
        subprocess.run(['curl','-fsSL','--retry','2','-o',tmp,url],check=True)
        if hashlib.sha1(tmp.read_bytes()).hexdigest()!=t['sha1']:
            raise ValueError(tmp)
        tmp.replace(path)
    print(path,path.stat().st_size)
if __name__=='__main__':
    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        list(pool.map(fetch,recordings()))
