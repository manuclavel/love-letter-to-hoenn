const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1250,height:890},reducedMotion:'reduce'})
  const url=(process.env.MAP_ORIGIN||'http://127.0.0.1:8767')+'/',errors=[]
  p.setDefaultTimeout(7500)
  p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  p.on('pageerror',err=>{errors.push(err.message);console.log(err.message)})
  await p.route(url,async r=>{
   const res=await r.fetch()
   const hook=`window.shipTest={areas,caves,caldera,water,gateAt,
    point:(u,v)=>[x+(u+.5)*16*z,y+(v+.5)*16*z],
    state:()=>[areas[selected].file,trackKey,detail?.file,detail?.ready],
    center:(a,u,v)=>{fit();x=W/2-(a.x+16*u+8)*3;y=H/2-(a.y+16*v+8)*3;z=3;render()}
   }`
   await r.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const state=()=>p.evaluate(()=>shipTest.state())
  const room=async file=>{
   await settle()
   const s=await state()
   assert.equal(s[2],file)
   if(file)await p.waitForFunction(()=>shipTest.state()[3])
  }
  const go=async file=>{
   const btn=p.locator('#passages [data-target="'+file+'"]').first()
   await btn.focus()
   await settle()
   await btn.click()
   await room(file==='Outside'?undefined:file)
  }
  const tile=async (u,v,file)=>{
   await p.evaluate(([u,v])=>{
    const [x,y]=shipTest.point(u,v)
    const scene=document.querySelector('#scene')
    if(y<90||y>scene.clientHeight-20||x<20||x>scene.clientWidth-20)
     scene.dispatchEvent(new WheelEvent('wheel',{deltaY:y-scene.clientHeight/2,deltaX:x-scene.clientWidth/2}))
   },[u,v])
   await settle()
   const [x,y]=await p.evaluate(([u,v])=>shipTest.point(u,v),[u,v])
   await p.mouse.click(t.x+x,t.y+y)
   await room(file)
  }
  await p.goto(url+'#AbandonedShip')
  await p.waitForFunction(()=>window.shipTest&&shipTest.state()[0]==='AbandonedShip_Deck')
  await settle()
  const t=await p.locator('#scene').boundingBox()
  await p.mouse.click(t.x+t.width/2,t.y+t.height/2)
  await room('AbandonedShip_Deck')
  await go('AbandonedShip_CaptainsOffice')
  await go('AbandonedShip_Deck')
  await go('AbandonedShip_Corridors_1F')
  await go('AbandonedShip_Corridors_B1F')
  await p.locator('#passages [data-target="AbandonedShip_Rooms_B1F"]').nth(1).click()
  await room('AbandonedShip_Rooms_B1F')
  await tile(13,6,'AbandonedShip_Underwater2')
  await go('AbandonedShip_Underwater1')
  await tile(5,4,'AbandonedShip_HiddenFloorCorridors')
  await go('AbandonedShip_HiddenFloorRooms')
  await go('AbandonedShip_HiddenFloorCorridors')
  await tile(0,10,'AbandonedShip_Underwater1')
  await go('AbandonedShip_Underwater2')
  await tile(17,4,'AbandonedShip_Rooms_B1F')
  await go('AbandonedShip_Corridors_B1F')
  await go('AbandonedShip_Corridors_1F')
  await go('AbandonedShip_Deck')
  await go('Outside')
  console.log('Ship round trip passed')
  const dive=async(file,u,v)=>{
   await p.evaluate(([file,u,v])=>shipTest.center(shipTest.areas.find(a=>a.file===file),u,v),[file,u,v])
   await p.mouse.click(t.x+t.width/2,t.y+t.height/2)
   await room('Underwater_'+file)
  }
  await dive('Route128',38,27)
  await go('Underwater_SeafloorCavern')
  await tile(6,5,'SeafloorCavern_Entrance')
  await tile(10,17,'Underwater_SeafloorCavern')
  await go('Underwater_Route128')
  await tile(38,27,undefined)
  await dive('Route134',60,31)
  await go('Underwater_SealedChamber')
  await p.mouse.wheel(0,3200)
  await p.waitForTimeout(100)
  await tile(12,44,'SealedChamber_OuterRoom')
  await go('SealedChamber_InnerRoom')
  await go('SealedChamber_OuterRoom')
  await tile(10,19,'Underwater_SealedChamber')
  await tile(11,44,undefined)
  await dive('Route124',10,3)
  await tile(10,3,undefined)
  await dive('Route127',31,79)
  await go('Underwater_Route128')
  await go('Underwater_Route127')
  await tile(31,78,undefined)
  const patches=await p.evaluate(()=>shipTest.caves.byRoom.get(shipTest.areas.find(a=>a.file==='Underwater_MarineCave')).choices.map(d=>{
   const a=shipTest.areas.find(a=>a.file===d.route)
   return [d.route,d.x-a.x/16,d.y-a.y/16]
  }))
  assert.equal(patches.length,8)
  for(const [route,u,v] of patches){
   await dive(route,u,v)
   await go('Underwater_MarineCave')
   await tile(9,6,'MarineCave_Entrance')
   await tile(10,17,'Underwater_MarineCave')
   await go('Underwater_'+route)
  }
  const rim=await p.evaluate(()=>{
   const {caldera,water}=shipTest
   const ids=[...caldera.diveTiles]
   return ids.map(id=>[id%256-64,Math.floor(id/256)-64]).filter(([x,y])=>x<0)
  })
  assert(rim.length)
  await dive('Route126',...rim[0])
  await go('Underwater_SootopolisCity')
  await tile(9,6,undefined)
  assert.equal((await state())[0],'SootopolisCity')
  await settle()
  await p.mouse.click(t.x+t.width/2,t.y+t.height/2)
  await room('Underwater_SootopolisCity')
  await go('Underwater_Route126')
  await p.locator('#excursions button').first().click()
  await room(undefined)
  console.log('Eight weather pools, Sootopolis and Route 126 passed')
  assert.deepEqual(errors,[])
  console.log('Dives passed')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
