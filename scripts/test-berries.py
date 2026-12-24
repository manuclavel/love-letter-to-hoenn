"""Compare the web blender with the local Emerald C functions. Requires cc and Node."""
import itertools, json, random, subprocess, sys, tempfile
from pathlib import Path
from cache import cache

root=Path(sys.argv[1])
src=(root/'src/berry_blender.c').read_text()
def extract(text,start,end):
    return text[text.index(start):text.index(end,text.index(start))]
h=(root/'include/pokeblock.h').read_text()
code="""
#include <stdio.h>
#include <stdint.h>
typedef uint8_t u8;
typedef uint16_t u16;
typedef int16_t s16;
typedef int s32;
typedef unsigned u32;
struct BlenderBerry {int itemId;u8 flavors[6];};
struct Pokeblock {u8 color,spicy,dry,sweet,bitter,sour,feel;};
int roll;
#define Random() roll
#define ARRAY_COUNT(a) (sizeof(a)/sizeof(*a))
#define AreBlenderBerriesSame(...) 1
#define ITEM_ENIGMA_BERRY 43
s16 sPokeblockFlavors[6],sDebug_PokeblockFactorFlavors[6],sDebug_PokeblockFactorFlavorsAfterRPM[6],sDebug_PokeblockFactorRPM,sPokeblockPresentFlavors[6];
enum {FLAVOR_SPICY,FLAVOR_DRY,FLAVOR_SWEET,FLAVOR_BITTER,FLAVOR_SOUR,FLAVOR_COUNT};
enum {"""+extract(h,'PBLOCK_CLR_NONE','};')+'};\n'
code+=extract(src,'static const u8 sBlackPokeblockFlavorFlags[]','};')+'};\n'
for name in ['static u32 CalculatePokeblockColor(', 'static void CalculatePokeblock(']:
    code+=extract(src,name,'\n}')+'\n}\n'
code+=r"""
int main(void){
 int n,rpm;
 struct BlenderBerry b[4];
 struct Pokeblock p;
 u8 f[6];
 while(scanf("%d%d%d",&n,&rpm,&roll)==3){
  for(int i=0;i<n;i++){
   scanf("%d",&b[i].itemId);
   for(int j=0;j<6;j++)scanf("%hhu",&b[i].flavors[j]);
  }
  CalculatePokeblock(b,&p,n,f,rpm);
  printf("%d %d %d %d %d %d %d\n",p.color,p.spicy,p.dry,p.sweet,p.bitter,p.sour,p.feel);
 }
}
"""
rows=json.loads((cache/'berries/entries.json').read_text())
rng=random.Random(123)
tests=[(ids,rpm,rng.randrange(65536)) for ids in itertools.combinations_with_replacement(range(43),2)
       for rpm in (0,332,333,10000,65535)]
tests.extend((rng.choices(range(43),k=rng.choice([3,4])),rng.randrange(65536),rng.randrange(65536)) for _ in range(5000))
def vector(ids,rpm,roll):
    a=[len(ids),rpm,roll]
    for i in ids:a.extend([i+1,*rows[i]['flavors'],rows[i]['smoothness']])
    return ' '.join(map(str,a))
with tempfile.TemporaryDirectory() as tmp:
    exe=Path(tmp)/'blend'
    subprocess.run(['cc','-x','c','-','-o',exe],input=code,text=True,check=True)
    expected=subprocess.check_output([exe],input='\n'.join(vector(*t) for t in tests),text=True).splitlines()
js="""
import {blend} from './src/berries.js'
import fs from 'node:fs'
const [rows,tests]=JSON.parse(fs.readFileSync(0,'utf8'))
for(const [ids,rpm,roll] of tests){
 const r=blend(ids.map(i=>rows[i]),rpm/100,roll)
 console.log(r.id,...r.values,r.feel)
}
"""
actual=subprocess.check_output(['node','--input-type=module','-e',js],input=json.dumps([rows,tests]),text=True).splitlines()
assert len(expected)==len(actual)==len(tests)
for t,a,b in zip(tests,expected,actual):assert a==b,(t,a,b)
print(len(tests),'recipes matched Emerald')
