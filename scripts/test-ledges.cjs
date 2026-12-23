// Run against the local map server. Observe final writers, including later
// landmark stamps, without adding any hooks to the shipping map.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({reducedMotion:'reduce'})
  const url='http://127.0.0.1:8767/'
  p.on('pageerror',console.error)
  await p.route(url,async r=>{
   const res=await r.fetch()
   await r.fulfill({response:res,body:(await res.text()).replace('</script>','window.audit={terrain,frameMs,landscape}</script>')})
  })
  await p.route('**/southwest.js',async r=>{
   const res=await r.fetch()
   // Terrain chunks share the atlas but each has its own patch list. Forget a
   // quadrant when a later rock, bank or other landmark replaces it.
   let code='window.stats={low:0,inner:0,ridges:0,missingTiers:0,spurs:0,wrongBacking:0}\n'+await res.text()
   const hook=(needle,more)=>{
    assert.equal(code.split(needle).length,2,'Expected one renderer hook for '+needle)
    code=code.replace(needle,needle+more)
   }
   hook('const cells=new Map()',`
 const observed=img.observed=new Map()
 function mark(u,v,type,width=8,height=8){
  if(contains(u/16,v/16))observed.set((v-top*16)*img.width+u-left*16,{type,width:Math.min(8,width),height:Math.min(8,height)})
 }`)
   hook('const key=(y+j-top*16)*img.width+x+i-left*16','\n   observed.delete(key)')
   hook('record(animate?name:null,u*16,v*16,x*16,y*16,w*16,h*16)',"\n  if(!animate)mark(x*16,y*16,'dry',w*16,h*16)")
   hook('record(\'Route109\',sx,sy,l,t)',"\n   if(inner&&contains(l/16,t/16)){window.stats.inner++;mark(l,t,'foam')}")
   hook('else tile(name,u,v,l,t,.5,.5,false)',"\n    if(contains(l,t)){window.stats.low++;mark(l*16,t*16,'dry')}")
   // These checks use the surrounding elevations independently of the
   // chosen donor. A single tile cannot face both left and right.
   hook('const j=v*3+u',`
      const ns=[altitude(x-1,y),altitude(x+1,y),altitude(x,y-1),altitude(x,y+1)]
      const stats=window.stats
      stats.ridges++
      // Bespoke landmarks and the original maps have their own walls.
      // An ordinary generated face can only draw a single tier.
      for(const [u,v] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){
       if(!vacant(u,v)||terrainTile(u,v)||caldera.shelf(u,v))continue
       if(z-altitude(u,v)>1)stats.missingTiers++
      }
      if(Math.max(ns[0],ns[1])<z||Math.max(ns[2],ns[3])<z)stats.spurs++
`)
   hook('&&(v===1||altitude(x,y+v-1)>0)',`
     if(interior&&ns.includes(0))stats.wrongBacking++`)
   await r.fulfill({response:res,body:code})
  })
  await p.goto(url)
  await p.waitForFunction(()=>window.audit)
  const result=await p.evaluate(()=>{
   const {terrain,landscape,frameMs}=window.audit
   const stats=window.stats
   Object.assign(stats,{dry:0,foam:0,movingRock:0,missingFoam:0})
   // Compare actual pixels in the final rendered chunks with the paused
   // map. A valid animation ID alone cannot distinguish surf from dry rock.
   const cv=document.createElement('canvas'),g=cv.getContext('2d',{willReadFrequently:true})
   const failures=[]
   for(const a of terrain){
    const obs=a.img.observed
    if(!obs?.size)continue
    cv.width=a.w;cv.height=a.h
    const base=new Uint32Array(a.img.getContext('2d').getImageData(0,0,a.w,a.h).data.buffer)
    const changes=new Set()
    for(let i=0;i<8;i++){
     g.clearRect(0,0,a.w,a.h)
     g.drawImage(landscape(a,(i+.5)*frameMs)||a.img,0,0)
     const frame=new Uint32Array(g.getImageData(0,0,a.w,a.h).data.buffer)
     for(const [k,{width,height}] of obs){
      if(changes.has(k))continue
      // Narrow roof trim borders animated water. Only sample inside the painted rectangle.
      compare:for(let y=0;y<height;y++)for(let x=0;x<width;x++){
       const q=k+y*a.w+x
       if(base[q]!==frame[q]){changes.add(k);break compare}
      }
     }
    }
    for(const [k,{type}] of obs){
     stats[type]++
     if(changes.has(k)===(type==='foam'))continue
     const fault=type==='dry'?'movingRock':'missingFoam'
     stats[fault]++
     if(failures.length<10)failures.push([fault,(a.x+k%a.w)/16,(a.y+Math.floor(k/a.w))/16])
    }
   }
   if(failures.length)throw Error(JSON.stringify(failures))
   return stats
  })
  console.log(result)
  assert(result.ridges>0&&result.dry>0&&result.foam>0)
  assert.equal(result.missingTiers,0,'Generated cliffs must descend one tier at a time')
  assert.equal(result.spurs+result.wrongBacking+result.movingRock+result.missingFoam,0)
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
