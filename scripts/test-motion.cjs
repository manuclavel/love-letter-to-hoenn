// Run with the preview server on port 8767 and Playwright installed.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
async function test(){
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('http://127.0.0.1:8767/#Route125')
  await page.waitForFunction(()=>document.querySelector('#motion').textContent==='Motion off' && document.querySelectorAll('.tag').length>0)
  assert.equal(await page.getAttribute('#fill','aria-pressed'),'true')
  await page.click('#fill')
  assert.equal(await page.getAttribute('#fill','aria-pressed'),'false')
  await page.click('#fill')
  await page.click('#motion')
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
   const changed=new Set()
   for(const a of [...world.areas,...world.extra]){
    a.img=new Image()
    a.img.src='/'+a.file+'.png'
    await a.img.decode()
    const canvas=landscape(a,0)
    if(!canvas)continue
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    const samples=[]
    for(const [id,xy] of Object.entries(locations[a.file])){
     const g=groups[id]
     if(changed.has(g[6])||g[7])continue
     const [x,y]=xy
     if(y+8<=canvas.height)samples.push([g[6],x,y,ctx.getImageData(x,y,8,8).data])
    }
    for(let i=1;i<=8;i++){
     landscape(a,i*frameMs)
     for(const [name,x,y,base] of samples){
      if(changed.has(name))continue
      if(ctx.getImageData(x,y,8,8).data.some((v,j)=>v!==base[j]))changed.add(name)
     }
    }
    maps++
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
  for(const name of ['General_Flower','General_Water','General_SandWaterEdge'])assert(result.changed.includes(name)&&result.southwest.includes(name),name)
  await page.click('#motion')
  assert.equal(await page.getAttribute('#motion','aria-pressed'),'false')
  console.log(result)
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
