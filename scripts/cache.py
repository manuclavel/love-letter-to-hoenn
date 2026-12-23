import csv, subprocess, hashlib, urllib.parse, concurrent.futures
from pathlib import Path
cache = Path.home()/'Library/Caches/love-letter-to-hoenn'
cache.mkdir(parents=True,exist_ok=True)

# FireRed/LeafGreen recordings used on Navel Rock and Birth Island.
FRLG_TRACKS={'FRLG-1-30','FRLG-1-61','FRLG-2-01'}

def recordings():
    with open('data/tracks.csv') as rows:
        yield from csv.DictReader(rows)
    with open('data/supplement.csv') as rows:
        for t in csv.DictReader(rows):
            if t['archive_id'] in FRLG_TRACKS:
                # The verified FLACs all credit Go Ichinose as artist.
                yield dict(t,artist='Go Ichinose')

def fetch(t):
    path=cache/(t['archive_id']+'.flac')
    if not path.exists() or hashlib.sha1(path.read_bytes()).hexdigest()!=t['sha1']:
        item='pkmn-frlg-soundtrack' if t['archive_id'] in FRLG_TRACKS else 'pkmn-rse-soundtrack'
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
