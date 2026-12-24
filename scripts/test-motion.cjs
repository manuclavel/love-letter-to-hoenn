// Run with the preview server on port 8767 and Playwright installed.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
async function test(){
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('http://127.0.0.1:8767/?debug#Route125')
  await page.waitForFunction(()=>document.body.classList.contains('still') && document.querySelector('#track').textContent && document.querySelectorAll('.tag').length>0)
  assert.equal(await page.getAttribute('#fill','aria-pressed'),'true')
  await page.click('#fill')
  assert.equal(await page.getAttribute('#fill','aria-pressed'),'false')
  await page.click('#fill')
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.waitForSelector('body:not(.still)')
  const result=await page.evaluate(async()=>{
   const {pose,walker,landscape,frameMs}=await import('/motion.js')
   const [routes,objects]=await Promise.all(['/motion.json','/objects'].map(url=>fetch(url).then(r=>r.json())))
   let total=0,movers=0,drawn=0,pokemon=0
   for(const [file,group] of Object.entries(routes)){
    for(const [key,r] of Object.entries(group)){
     const o=objects[file].find(o=>o.x+','+o.y===key)
     const a={file}
     total++
     if(o.kind==="pokemon")pokemon++
     const img=new Image()
     img.src='/sprites/'+o.asset
     await img.decode()
     o.sheet=img
     if(walker(a,o,0))drawn++
     // A blocked corner can trap a patrol in a two-tile loop even
     // though each individual step passes collision checks.
     if(r.mode==='sequence'||r.mode==='patrol'){
      const patrol={...o}
      pose(a,patrol,0)
      let steps=0
      for(let n=1;n<=2*Object.keys(r.graph).length;n++){
       const p=pose(a,patrol,n*frameMs+.01)
       if(!p.dx&&!p.dy){steps=n;break}
      }
      if(!steps)throw Error('Patrol never returned home '+file+' '+key)
      if(file==='MagmaHideout_2F_1R'&&key==='12,14'&&steps!==26)throw Error('Incomplete Magma loop')
     }
     let moved=false
     for(let t=0;t<20000;t+=50){
      const {dx,dy,dir,frame,flip}=walker(a,o,t)
      if(!Number.isInteger(frame)||(frame+1)*o.w>img.width)throw Error(o.asset+' frame '+frame)
      if(o.title.includes('Cindy')&&file==='Route104'&&!(dir==='U'&&frame===1||dir==='R'&&frame===2&&flip))throw Error('Cindy')
      if(!Number.isFinite(dx+dy)||!r.dirs.includes(dir))throw Error(file+key)
      if(dx||dy)moved=true
      if(r.graph['0,0']&&!(Math.round(dx/16)+','+Math.round(dy/16) in r.graph))throw Error(file+key)
     }
     if(moved!==Boolean(r.graph['0,0']))throw Error('Movement mismatch '+file+key)
     if(moved)movers++
    }
   }
   const world=await (await fetch('/world')).json()
   let maps=0
   const {locations,groups}=await (await fetch('/animations/tiles.json')).json()
   function checkSteam(a,canvas){
    // Lavaridge's four pool and two sand vents share the same frames.
    // Count the two steam shades, independent of the ground underneath.
    const vents=[[3,4,0],[6,4,0],[6,7,0],[4,3,2],[5,5,2],[2,7,2]]
    const sizes=[12,26,40,20] // opaque pixels in Emerald's steam/0..3.png
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    const still=Object.assign(document.createElement('canvas'),{width:a.w,height:a.h}).getContext('2d')
    still.drawImage(a.img,0,0)
    const read=(c,x,y)=>c.getImageData(x*16,y*16,16,16).data
    for(const tick of [0,15,16,31,32,47,48,63,64,255,256]){
     landscape(a,(tick+.01)*frameMs/16)
     for(const [x,y,shift] of vents){
      const pixels=read(ctx,x,y)
      let steam=0
      for(let i=0;i<pixels.length;i+=4){
       const v=pixels[i]
       if((v===248||v===208)&&v===pixels[i+1]&&v===pixels[i+2])steam++
      }
      if(steam!==sizes[(Math.floor(tick/16)+shift)%4])throw Error('Steam phase '+[x,y,tick])
      // The unanimated capture uses frame 2 for the first group.
      if(tick===32&&!read(still,x,y).every((v,i)=>pixels[i]===v))throw Error('Steam background '+[x,y])
     }
    }
   }
   const changed=new Set()
   for(const a of [...world.areas,...world.extra]){
    a.img=new Image()
    a.img.src='/'+a.file+'.png'
    await a.img.decode()
    const canvas=landscape(a,0)
    if(a.file==='LavaridgeTown')checkSteam(a,canvas)
    if(!canvas)continue
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    // Compare adjacent ticks so a whole fountain cycle cannot fall between
    // samples. Only credit a layer when its own timer is the one advancing.
    const samples=[]
    for(const [id,[x,y]] of Object.entries(locations[a.file])){
     const g=groups[id],layers=[[g[0],g[1],g[6]]]
     if(g[7])layers.push([g[7][0],g[7][1],g[7][4]])
     if(layers.every(([, ,name])=>changed.has(name)))continue
     samples.push({x,y,layers,last:ctx.getImageData(x,y,8,8).data})
    }
    for(let tick=1;tick<=128;tick++){
     if(samples.every(s=>s.layers.every(([, ,name])=>changed.has(name))))break
     landscape(a,(tick+.01)*frameMs/16)
     for(const s of samples){
      const due=s.layers.filter(([period,offset])=>tick%period===offset)
      if(!due.length)continue
      const now=ctx.getImageData(s.x,s.y,8,8).data
      if(due.length===1&&now.some((v,i)=>v!==s.last[i]))changed.add(due[0][2])
      s.last=now
     }
    }
    maps++
   }
   for(const g of groups){
    for(const name of [g[6],g[7]?.[4]])if(name&&!changed.has(name))throw Error('No visible motion for '+name)
   }
   const {southwest}=await import('/southwest.js')
   const fill=southwest(world.areas)
   const ctx=landscape(fill,0).getContext('2d')
   const samples=Object.entries(fill.patches).map(([id,[x,y]])=>{
    const g=groups[id]
    return [g[7]?.[4]??g[6],x,y,ctx.getImageData(x,y,8,8).data]
   })
   const southwestChanges=new Set()
   for(let i=1;i<=8;i++){
    landscape(fill,i*frameMs)
    for(const [name,x,y,base] of samples){
     if(southwestChanges.has(name))continue
     if(ctx.getImageData(x,y,8,8).data.some((v,j)=>v!==base[j]))southwestChanges.add(name)
    }
   }
   return {total,movers,drawn,maps,pokemon,changed:[...changed],southwest:[...southwestChanges]}
  })
  assert.deepEqual(errors,[])
  assert.equal(result.drawn,result.total)
  assert(result.changed.includes('Lavaridge_Steam'))
  for(const name of ['General_Flower','General_Water','General_SandWaterEdge'])assert(result.changed.includes(name)&&result.southwest.includes(name),name)
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForSelector('body.still')
  assert(await page.locator('body.still').count())
  console.log(result)
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
