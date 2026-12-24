// Run with the local map server and a rebuilt Emerald animation cache.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1250,height:890},reducedMotion:'reduce'})
  const url='http://127.0.0.1:8767/?debug',errors=[]
  p.setDefaultTimeout(7500)
  p.on('pageerror',err=>errors.push(err.message))
  await p.route(url,async route=>{
   const res=await route.fetch()
   const hook=`window.flightTest={
    southern,walker,frameMs,
    file:()=>detail?.file,
    visible:()=>visible.filter(o=>['Latios','Latias'].includes(o.title)),
    at:(u,v)=>areas[hit(x+u*z,y+v*z)]?.file,
    center:()=>[x+southern.flight.x*z,y+southern.flight.y*z,z]
   }`
   await route.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  await p.goto(url+'#SouthernIsland')
  const ready=()=>p.waitForFunction(()=>window.flightTest&&flightTest.visible().length===2)
  await ready()
  const guests=()=>p.evaluate(()=>flightTest.visible())
  assert(await p.locator('body.still').count())
  const start=await guests()
  const blue=start.find(o=>o.title==='Latios')
  const box=await p.locator('#scene').boundingBox()
  await p.mouse.move(box.x+blue.l+blue.w/2,box.y+blue.t+blue.h/2)
  assert.equal(await p.textContent('#tooltip'),'Latios')
  assert.deepEqual(await guests(),start)

  const result=await p.evaluate(()=>{
   const {southern,walker,frameMs,at,center}=flightTest
   const {flight,interior,actors}=southern
   if(flight.objects!==interior.objects||flight.x!==actors.x+16||flight.y!==actors.y-14*16)throw Error('Incorrect clearing offset')
   const [l,t,z]=center()
   const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
   const colors=[]
   for(const o of flight.objects){
    if(o.orbit===undefined)continue
    const still=flightTest.visible().find(v=>v.title===o.title)
    if(Math.round(l+(16*o.x-8)*z)!==still.l||Math.round(t+(16*o.y-16)*z)!==still.t)throw Error('Misplaced flyer')
    ctx.clearRect(0,0,96,32)
    ctx.drawImage(o.sheet,0,0)
    const rgba=ctx.getImageData(0,0,96,32).data
    let tint=0
    for(let i=0;i<rgba.length;i+=4)tint+=rgba[i]-rgba[i+2]
    colors.push([o.title,Math.sign(tint)])
   }
   const positions=[]
   for(let tick=0;tick<=352;tick++){
    const pair=[]
    for(const o of flight.objects.filter(o=>o.orbit!==undefined)){
     const {dx,dy,frame,dir,flip}=walker(flight,o,(tick+.5)*frameMs/16)
     const cx=o.x*16+8+dx,cy=o.y*16+dy
     const slot=Math.floor((tick+o.orbit)/8)%4
     if(frame!==[1,0,2,0][slot]||flip!==(dir==='R'))throw Error('Wrong Emerald frame '+tick)
     if(at(flight.x+cx,flight.y+cy)!==southern.exterior.file)throw Error('Outside Southern Island')
     const prev=positions.at(-1)?.[pair.length]
     if(prev&&Math.hypot(prev[0]-cx,prev[1]-cy)>2)throw Error('Discontinuity '+tick)
     pair.push([cx,cy,frame])
    }
    const [[ax,ay],[bx,by]]=pair
    if(ax+bx!==432||ay+by!==368||Math.hypot(ax-bx,ay-by)<98)throw Error('Lost separation '+tick)
    positions.push(pair)
   }
   const xs=positions.map(row=>row[0][0]),ys=positions.map(row=>row[0][1])
   return {colors,start:positions[0],end:positions.at(-1),range:[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)]}
  })
  assert.deepEqual(result.colors,[['Latios',-1],['Latias',1]])
  assert.deepEqual(result.range,[152,280,134,234])
  assert.deepEqual(result.start,result.end)
  const moving=before=>p.waitForFunction(before=>flightTest.visible().length===2&&flightTest.visible().every((v,i)=>Math.abs(v.t-before[i].t)>2),before)
  await p.emulateMedia({reducedMotion:'no-preference'})
  await p.waitForSelector('body:not(.still)')
  await moving(start)
  assert.equal((await guests()).length,2)
  if(!await p.isVisible('#fill'))await p.click('#settings')
  await p.click('#fill')
  assert.equal((await guests()).length,0)
  if(!await p.isVisible('#fill'))await p.click('#settings')
  await p.click('#fill')
  await ready()
  // Let the regional zoom finish before visiting the standalone clearing.
  await p.waitForFunction(async()=>{
   const before=flightTest.center()
   await new Promise(requestAnimationFrame)
   return before.every((v,i)=>v===flightTest.center()[i])
  })
  await p.evaluate(()=>location.hash='SouthernIsland-2')
  await p.waitForFunction(()=>flightTest.file()==='SouthernIsland-2')
  await ready()
  await moving(await guests())
  await p.emulateMedia({reducedMotion:'reduce'})
  await p.waitForSelector('body.still',{state:'attached'})
  const paused=await guests()
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  assert.deepEqual(await guests(),paused)
  await p.evaluate(()=>location.hash='SouthernIsland-1')
  await p.waitForFunction(()=>flightTest.file()==='SouthernIsland-1')
  assert.equal((await guests()).length,0)
  assert.deepEqual(errors,[])
  console.log('Both palettes, 352 flight ticks, wrap, sprite layers, tooltips, motion and both views passed.')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
