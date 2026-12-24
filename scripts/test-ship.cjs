// Run against the local atlas. The full deck shares Route 108's water
// and keeps the original trainer islet, item and swimmer paths clear.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1250,height:890},reducedMotion:'reduce'})
  const url='http://127.0.0.1:8767/',errors=[]
  p.setDefaultTimeout(10000)
  p.on('pageerror',err=>errors.push(err.message))
  await p.route(url,async r=>{
   const res=await r.fetch()
   const hook=`window.shipTest={ship,sourceMaps,landscape,frameMs,regionLayers,
    point:(u,v)=>[x+(u+.5)*16*z,y+(v+.5)*16*z],
    hit:(u,v)=>areas[hit(...window.shipTest.point(u,v))]?.file,
    state:()=>[areas[selected].file,trackKey,!!detail],
    visible:()=>visible.filter(o=>o.l>=0&&o.t>=0&&o.l+o.w<=W&&o.t+o.h<=H).map(o=>o.title)
   }`
   await r.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const state=()=>p.evaluate(()=>shipTest.state())
  const name='AbandonedShip_Deck',shipState=[name,'2-40',false],routeState=['Route108','1-22',false]
  await p.goto(url+'#AbandonedShip')
  await p.waitForFunction(()=>window.shipTest&&shipTest.state()[0]==='AbandonedShip_Deck')
  await settle()
  await p.fill('#volume','0')
  assert.deepEqual(await state(),shipState)
  await p.evaluate(async()=>{
   const {ship:{layer,route},regionLayers,sourceMaps,landscape,frameMs,hit}=shipTest
   const deck=sourceMaps.find(s=>s.file==='AbandonedShip_Deck')
   const paths=(await (await fetch('/motion.json')).json()).Route108
   if(regionLayers.indexOf(layer)<=regionLayers.indexOf(route))throw Error('Missing ship layer')
   // All occupied tiles and movement destinations remain outside the overlay.
   for(const o of route.objects){
    const graph=paths[o.x+','+o.y]?.graph??{}
    for(const node of ['0,0',...Object.keys(graph)]){
     const [dx,dy]=node.split(',').map(Number)
     const u=route.x/16+o.x+dx,v=route.y/16+o.y+dy
     if(hit(u,v)!=='Route108'||u*16>=layer.x&&u*16<layer.x+layer.w&&v*16>=layer.y&&v*16<layer.y+layer.h)
      throw Error('Overlapping Route 108 event '+o.title)
    }
   }
   for(const [x,y] of [[149,352],[163,355],[167,351],[168,355],[169,361],[178,355]])
    if(hit(x,y)!==deck.file)throw Error('Unselectable deck '+[x,y])
   for(const [x,y] of [[169,364],[169,366],[178,361],[182,364],[181,365],[183,365]])
    if(hit(x,y)!==route.file)throw Error('Oversized ship target '+[x,y])
   const c=Object.assign(document.createElement('canvas'),{width:16,height:16}).getContext('2d',{willReadFrequently:true})
   const seen=new Set()
   for(const t of [null,...Array.from({length:8},(_,i)=>(i+.5)*frameMs)]){
    function read(a,u,v){
     c.clearRect(0,0,16,16)
     c.drawImage(t!==null&&landscape(a,t)||a.img,u*16,v*16,16,16,0,0,16,16)
     return new Uint32Array(c.getImageData(0,0,16,16).data.buffer)
    }
    function check(x,y,a,u,v){
     const pixels=read(layer,x-layer.x/16,y-layer.y/16)
     const expected=read(a,u,v)
     if(!pixels.every((p,i)=>p===expected[i]))throw Error('Ship tile mismatch '+[x,y,t])
     return pixels
    }
    // Both hatches, the office, stairs, cargo, broken boards and windows.
    for(const [u,v] of [[8,9],[13,9],[12,5],[13,15],[14,15],[17,3],[6,9],[6,10],[4,11],[15,7]])
     check(155+u,346+v,deck,u,v)
    check(178,361,route,2,0)
    check(169,366,route,20,4)
    check(169,363,route,21,1)
    seen.add(check(170,365,route,21,1).join())
   }
   if(seen.size<2)throw Error('Frozen shoal')
  })
  const clickAt=async(x,y)=>{
   const [u,v]=await p.evaluate(([x,y])=>shipTest.point(x,y),[x,y])
   const box=await p.locator('#scene').boundingBox()
   await p.mouse.click(box.x+u,box.y+v)
   await settle()
  }
  await clickAt(181,365)
  assert.equal(await p.textContent('#speaker'),'Cooltrainer Carolina')
  assert(await p.isVisible('#trainer-box'))
  assert.deepEqual(await state(),shipState)
  await p.keyboard.press('Escape')
  // Select Route 108 on the water between Carolina and Cory.
  await clickAt(182,365)
  assert.deepEqual(await state(),routeState)
  await clickAt(169,361)
  assert.deepEqual(await state(),shipState)
  await p.waitForFunction(()=>document.querySelector('#play').getAttribute('aria-label')==='Pause')
  await p.click('#fill')
  assert.deepEqual(await state(),routeState)
  assert.equal(await p.locator('#place option:text-is("Abandoned Ship")').count(),0)
  assert.equal(await p.evaluate(()=>shipTest.hit(169,361)),'Route108')
  await p.click('#fill')
  await p.evaluate(()=>location.hash='AbandonedShip_Deck')
  await p.waitForFunction(()=>shipTest.state()[0]==='AbandonedShip_Deck')
  assert.deepEqual(await state(),shipState)
  for(const [width,height] of [[1250,890],[390,844],[740,360]]){
   await p.setViewportSize({width,height})
   await settle()
   await p.selectOption('#place',{label:'Abandoned Ship'})
   await settle()
   const objects=await p.evaluate(()=>shipTest.visible())
   for(const name of ['Star Piece','Cooltrainer Carolina','Sailor Cory'])assert(objects.includes(name),name+' missing at '+width)
   assert.equal(await p.textContent('#track'),'Abandoned Ship')
  }
  assert.deepEqual(errors,[])
  console.log('Ship artwork, tides, Route 108 clearance, playback, links and phone framing passed.')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
