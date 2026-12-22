import csv, subprocess, hashlib, urllib.parse, concurrent.futures
from pathlib import Path
cache = Path.home()/'Library/Caches/love-letter-to-hoenn'
cache.mkdir(parents=True,exist_ok=True)
def fetch(t):
    path=cache/(t['archive_id']+'.flac')
    if not path.exists() or hashlib.sha1(path.read_bytes()).hexdigest()!=t['sha1']:
        url='https://archive.org/download/pkmn-rse-soundtrack/'+urllib.parse.quote(t['flac_path'])
        tmp=path.with_suffix('.part')
        subprocess.run(['curl','-fsSL','--retry','2','-o',tmp,url],check=True)
        if hashlib.sha1(tmp.read_bytes()).hexdigest()!=t['sha1']:
            raise ValueError(tmp)
        tmp.replace(path)
    print(path,path.stat().st_size)
if __name__=='__main__':
    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        list(pool.map(fetch,[t for t in csv.DictReader(open('data/tracks.csv'))]))
