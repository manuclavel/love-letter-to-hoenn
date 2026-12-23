"""Estimate local joins for the exact archive FLACs. Needs ffmpeg and NumPy."""
import csv, subprocess, json, time, sys
import numpy as np
from cache import cache, NAVEL_ROCK
R=44100
pilot={'1-05':(209916,2362731),'1-11':(441000,1492212),
       '1-12':(215208,1701166),'1-20':(257544,1350448)}

def measure(t):
    key=t['archive_id']
    if key in pilot:
        return dict(start=pilot[key][0],period=pilot[key][1],status='Pilot')
    path=cache/(key+'.flac')
    x=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',path,
        '-ar',str(R),'-ac','2','-f','f32le','-']),dtype='f').reshape(-1,2)
    mono=x.mean(axis=1)
    intro=float(t['start_s'])
    expected=float(t['end_s'])-intro
    # Compare spectral envelopes every 10 ms across the repeated passage.
    blocks=mono[:len(x)//441*441].reshape(-1,441)
    spectrum=np.log1p(10*abs(np.fft.rfft(blocks*np.hanning(441)))[:,:150:3]).astype('f')
    first=int(100*(intro*1.005+.12))
    last=min(first+int(expected*90),len(blocks)-int(expected*105)-150)
    if last-first<90:
        return dict(start=0,period=0,status='Review')
    a=spectrum[first:last:4]
    def distance(k):
        return np.mean((a-spectrum[first+k:last+k:4])**2)
    mid=round(expected*100.46)
    radius=max(25,min(130,int(expected*4)))
    k=min(range(mid-radius,mid+radius+1),key=distance)
    ratio=float(distance(k)/max(1e-8,np.mean((a-a.mean(axis=0))**2)))
    # Locate matching sample phases at distributed points, then measure both channels.
    lags=[]
    best=(float('inf'),0,0)
    for i in np.linspace(first*441,(last-10)*441,28,dtype=int):
        j=i+k*441
        ref=mono[i:i+3528]
        if np.std(ref)<.005: continue
        chunk=mono[j-1150:j+1150+3528]
        lag=int(np.argmax(np.correlate(chunk,ref)))+k*441-1150
        lags.append(lag)
        for off in (0,882,1764):
            p=int(i+off)
            u=x[p:p+1764]
            v=x[p+lag:p+lag+1764]
            score=float(np.sqrt(np.sum((u-v)**2)/max(.001,np.sum(u*u))))
            best=min(best,(score,p+1764,lag))
    # For weaker joins, check every 40 ms block at the most common lags.
    if best[0]>.10:
        from collections import Counter
        begin=first*441
        size=((last-first)//4)*1764
        a=x[begin:begin+size].reshape(-1,3528)
        power=np.sum(a*a,axis=1)
        for center,_ in Counter(lags).most_common(3):
            for delay in range(center-1,center+2):
                b=x[begin+delay:begin+delay+size].reshape(a.shape)
                scores=np.sqrt(np.sum((a-b)**2,axis=1)/np.maximum(.001,power))
                scores[power<.1]=np.inf
                index=int(scores.argmin())
                best=min(best,(float(scores[index]),begin+1764*(index+1),delay))
    error,start,period=best
    if not period: return dict(start=0,period=0,status='Review')
    return dict(start=start,period=period,error=round(error,5),spectral=round(ratio,4),
                status='Review' if error>.22 or ratio>.85 else 'Calibrated')

if __name__=='__main__':
    from pathlib import Path
    dest=Path('data/joins.json')
    results=json.loads(dest.read_text()) if dest.exists() else {}
    if '--refine' in sys.argv:
        results={k:v for k,v in results.items() if v.get('error',0)<=.10}
    while True:
        rows=[t for t in csv.DictReader(open('data/tracks.csv')) if t['loop']=='marked' and t['archive_id'] not in results]
        # Supplementary recordings use Emerald's own marked sequences.
        with open('data/sequences.csv') as sequences:
            rows.extend(t for t in csv.DictReader(sequences)
                        if t['game']=='E' and t['loop']=='marked' and
                        t['archive_id'] in NAVEL_ROCK and t['archive_id'] not in results)
        if not rows: break
        for t in rows:
            key=t['archive_id']
            if not (cache/(key+'.flac')).exists(): continue
            results[key]=measure(t)
            print(key,results[key],flush=True)
            dest.write_text(json.dumps(results,indent=2,sort_keys=True)+'\n')
        if '--watch' not in sys.argv: break
        time.sleep(3)
