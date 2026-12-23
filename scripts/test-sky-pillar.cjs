// Check the regional tower, including links to the former summit view.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const url='http://127.0.0.1:8767/'
  const p=await b.newPage({viewport:{width:1250,height:890},reducedMotion:'reduce'})
  const errors=[]
  p.setDefaultTimeout(7500)
  p.on('pageerror',err=>errors.push(err.message))
  await p.route(url,async r=>{
   const res=await r.fetch()
   const hook=`window.pillarTest=()=>{
    const {island,model,actor}=tower
    const ray=actor.objects[0]
    const u=actor.x+ray.x*16+8,v=actor.y+ray.y*16-16
    const point=(a,b)=>[x+a*z,y+b*z]
    const at=(a,b)=>areas[hit(...point(a,b))]?.file
    const deck=point(u,v)
    const source=world.extra.find(a=>a.file==='SkyPillar_Top')
    return {
     origin:[island.x/16,island.y/16],native:source.objects.includes(ray),
     listed:areas.includes(source),selected:areas[selected].file,
     actors:visible.filter(o=>o.title==='Rayquaza').map(o=>[o.l+o.w/2,o.t+o.h/2]),
     deck,wall:point(u,island.y-32),top:y+model.y*z,bottom:y+(island.y+island.h)*z,H,
     targets:[at(u,v),at(u,island.y-32),at(island.x+232,island.y+87)],
     outside:[at(model.x+1,model.y+1),at(537*16,229*16)],
     track:trackKey,detail:detail?.file
    }
   }`
   await r.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const check=()=>p.evaluate(()=>pillarTest())
  const exterior='SkyPillar(Exterior)'
  await p.goto(url+'#SkyPillar')
  await p.waitForFunction(()=>window.pillarTest&&document.querySelector('#track').textContent==='Mt. Chimney')
  await p.fill('#volume','0')
  for(const [width,height] of [[1250,890],[390,844],[740,360]]){
   await p.setViewportSize({width,height})
   await settle()
   await p.selectOption('#place',{label:'Sky Pillar'})
   await settle()
   const s=await check()
   assert.deepEqual(s.origin,[514,234])
   assert.equal(s.native,true)
   assert.equal(s.listed,false)
   assert.equal(s.selected,exterior)
   assert.equal(s.detail,undefined)
   assert.equal(await p.locator('#place option').filter({hasText:/Sky Pillar/}).count(),1)
   assert.equal(await p.locator('#excursions button').count(),0)
   assert.equal(s.track,'1-46')
   assert.equal(s.actors.length,1)
   const [x,y]=s.deck
   assert(Math.abs(s.actors[0][0]-x)<=1&&Math.abs(s.actors[0][1]-y)<=1)
   assert.deepEqual(s.targets,[exterior,exterior,exterior])
   assert(s.outside.every(v=>v!==exterior))
   assert(s.top>=0&&s.bottom<=s.H)
   const target=await p.evaluate(([x,y])=>{
    const scene=document.getElementById('scene')
    const box=scene.getBoundingClientRect()
    return document.elementFromPoint(box.left+x,box.top+y).id
   },s.deck)
   assert(['world','scene'].includes(target),'Obstructed summit at '+width+' by '+target)
   console.log(width,height,'verified Rayquaza and the roof, walls and entrance')
  }
  await p.setViewportSize({width:1250,height:890})
  await settle()
  await p.selectOption('#place',{label:'Sky Pillar'})
  await settle()
  await p.waitForFunction(()=>document.querySelector('#play').getAttribute('aria-label')==='Pause')
  await p.click('#play')
  for(const value of ['off','ordinary','all','opening']){
   await p.selectOption('#objects',value)
   assert.equal((await check()).actors.length,value==='off'?0:1)
  }
  await p.click('#fill')
  const raw=await check()
  assert.equal(raw.actors.length,0)
  assert.deepEqual(raw.targets,[undefined,undefined,exterior])
  await p.click('#fill')
  const {deck,wall}=await check()
  const box=await p.locator('#scene').boundingBox()
  await p.mouse.click(box.x+deck[0],box.y+deck[1])
  // The resident opens its entry. Tapping the structure still starts music.
  await p.waitForSelector('#dex-name')
  assert.equal(await p.textContent('#dex-name'),'RAYQUAZA')
  assert.equal(await p.getAttribute('#play','aria-label'),'Play')
  await p.click('#dex-close')
  await p.waitForURL('**/#SkyPillar')
  await p.mouse.click(box.x+wall[0],box.y+wall[1])
  await p.waitForFunction(()=>document.querySelector('#play').getAttribute('aria-label')==='Pause')
  await settle()
  const roof=await check()
  assert.equal(roof.selected,exterior)
  assert.equal(roof.detail,undefined)
  assert.equal(roof.actors.length,1)
  assert.equal(await p.locator('#excursions button').count(),0)
  // Follow an old bookmark from a different island's interior.
  await p.evaluate(()=>location.hash='FarawayIsland_Interior')
  await p.waitForFunction(()=>pillarTest().detail==='FarawayIsland_Interior')
  await p.evaluate(()=>location.hash='SkyPillar_Top')
  await p.waitForFunction(()=>pillarTest().selected==='SkyPillar(Exterior)')
  await settle()
  const legacy=await check()
  assert.equal(legacy.detail,undefined)
  assert.equal(legacy.actors.length,1)
  assert.deepEqual(legacy.deck,roof.deck)
  assert.equal(legacy.track,'1-46')
  assert.equal(await p.locator('#excursions button').count(),0)
  assert.deepEqual(errors,[])
  console.log('Layer controls, Rayquaza entry, tower click, music and summit bookmark passed.')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
