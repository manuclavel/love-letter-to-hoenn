// Run against the local map preview with Chrome and Playwright.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1366,height:840},reducedMotion:'reduce'})
  const url=(process.env.MAP_ORIGIN||'http://127.0.0.1:8767')+'/',errors=[]
  p.setDefaultTimeout(7500)
  p.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  await p.route(url,async r=>{
   const res=await r.fetch()
   const hook=`window.testSites={sites,areas,landscape,visible,tracks,frameMs,caves,regionLayers,withActors,
    file:()=>areas[selected].file,cut:()=>openSite()?.area.file,detail:()=>detail?.ready&&detail.file,
    at:(u,v)=>areas[hit(x+u*16*z,y+v*16*z)]?.file,
    target:(u,v)=>areas[pointerHit(x+u*16*z,y+v*16*z)]?.file,
    point:(u,v)=>[x+u*16*z,y+v*16*z],door:()=>arrival?.door,
    ready:()=>!detail&&!!arrival&&z>min*1.3
   }`
   await r.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  await p.goto(url)
  await p.waitForFunction(()=>window.testSites)
  const checks=await p.evaluate(()=>{
   const {sites,at,target,tracks,caves,regionLayers,withActors}=testSites
   const permanent=[]
   for(const [a,s] of sites){
    if(s.fixed)permanent.push(a.file)
    for(const [x,y] of s.doors)if(at(x+.5,y+.5)!==a.file)throw Error('Missed door '+a.file)
   }
   for(const [a,group] of caves.byRoom){
    if(a.indoor==='building')continue
    if(a.file!=='CaveOfOrigin_B1F'&&!tracks[a.key])throw Error('Missing track '+a.file)
    if(regionLayers.includes(a)||withActors.some(row=>row.file===a.file))throw Error('Exposed '+a.file)
    for(const d of group.doors){
     const first=group.rooms[d.floor||0].file
     const dest=first==='MarineCave_End'?'Underwater_'+d.route:
      first==='SeafloorCavern_Entrance'?'Underwater_Route128':
      first==='SealedChamber_OuterRoom'?'Underwater_Route134':first
     if(target(d.x,d.y)!==dest)throw Error('Wrong entrance '+a.file+' '+target(d.x,d.y)+' vs '+dest)
    }
   }
   const groups=[...new Set(caves.byRoom.values())].filter(g=>g.rooms[0].indoor!=='building')
   return {permanent,rooms:groups.flatMap(g=>g.rooms).length,groups:groups.length}
  })
  assert.deepEqual(checks,{permanent:['RusturfTunnel','LilycoveCity_DepartmentStoreRooftop'],rooms:87,groups:30})
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const goto=async hash=>{
   await p.evaluate(h=>location.hash=h,hash)
   await settle()
  }
  async function enter(file){
   await p.waitForFunction(()=>testSites.ready())
   assert.equal(await p.locator('#entrance').isVisible(),true)
   const {x,y,width,height}=await p.locator('#scene').boundingBox()
   const [u,v]=await p.evaluate(()=>{
    const d=testSites.door()
    return testSites.point(d.x,d.y)
   })
   assert(Math.abs(u-width/2)<2&&Math.abs(v-height/2)<2,'Entrance outside center '+file)
   await p.mouse.click(x+u,y+v)
   await p.waitForFunction(f=>testSites.detail()===f,file)
   assert(await p.locator('#entrance').isHidden())
  }
  async function outside(){
   await p.getByRole('button',{name:'← Outside'}).click()
   await settle()
   assert(await p.evaluate(()=>testSites.ready()))
  }
  const targets={
   SeafloorCavern:'SeafloorCavern_Entrance',AlteringCave:'AlteringCave',CaveOfOrigin:'CaveOfOrigin_Entrance',
   VictoryRoad:'VictoryRoad_1F',MirageTower:'MirageTower_1F',NewMauville:'NewMauville_Inside',MeteorFalls:'MeteorFalls_1F_1R',GraniteCave:'GraniteCave_1F',
   FieryPath:'FieryPath',ScorchedSlab:'ScorchedSlab',DesertRuins:'DesertRuins',
   AncientTomb:'AncientTomb',IslandCave:'IslandCave',ShoalCave:'ShoalCave_LowTideEntranceRoom',
   TerraCave:'TerraCave_End',MarineCave:'MarineCave_End',ArtisanCave:'ArtisanCave_1F',
   MagmaHideout:'MagmaHideout_1F',AquaHideout:'AquaHideout_1F'
  }
  const legends={AncientTomb:'Registeel',DesertRuins:'Regirock',IslandCave:'Regice',TerraCave:'Groudon',MarineCave:'Kyogre'}
  for(const [hash,file] of Object.entries(targets)){
   await goto(hash)
   assert.equal(await p.evaluate(()=>testSites.file()),file)
   await enter(file)
   const title=legends[hash]
   if(['DesertRuins','IslandCave','AncientTomb'].includes(hash)){
    const chamber=p.locator('#passages [data-target="Inner chamber"]')
    await chamber.focus()
    await chamber.click()
    assert.equal(await p.textContent('#excursions span'),'Inner chamber')
   }
   if(title){
    const actor=await p.evaluate(name=>testSites.visible.find(o=>o.title===name&&o.pokemon),title)
    assert(actor,title)
    const box=await p.locator('#scene').boundingBox()
    await p.mouse.click(box.x+actor.l+actor.w/2,box.y+actor.t+actor.h/2)
    await p.waitForSelector('#dex-name')
    assert.equal(await p.textContent('#dex-name'),title.toUpperCase())
    await p.keyboard.press('Escape')
    await p.waitForSelector('.pokedex',{state:'hidden'})
   }
   const passage=async room=>{
    const door=p.locator('#passages [data-target="'+room+'"]').first()
    await door.focus()
    await door.click()
    await p.waitForFunction(f=>testSites.detail()===f,room)
    assert.equal(await p.locator('#excursions button').count(),1)
    assert(await p.locator('#excursions span').innerText())
   }
   if(hash==='ShoalCave'){
    await p.selectOption('#place','switch-tide')
    await passage('ShoalCave_HighTideInnerRoom')
    await p.selectOption('#place','switch-tide')
    for(const room of ['Stairs','Inner','Lower','Ice'])await passage('ShoalCave_LowTide'+room+'Room')
    await p.selectOption('#place','switch-tide')
    await p.waitForFunction(()=>testSites.detail()==='ShoalCave_HighTideEntranceRoom')
   }else{
    // Traverse the actual graph, including non-linear rooms and one-way exits.
    const graph=await p.evaluate(f=>{
     const {areas,caves}=testSites
     const {rooms}=caves.byRoom.get(areas.find(a=>a.file===f))
     return Object.fromEntries(rooms.map(a=>[a.file,[...(a.passages??[]).map(p=>p[2]),a.pool?.target[0]].filter(t=>rooms.some(r=>r.file===t))]))
    },file)
    let current=file
    const seen=new Set([current])
    while(seen.size<Object.keys(graph).length){
     const queue=[[current]],checked=new Set()
     let path
     while(queue.length){
      const route=queue.shift(),room=route.at(-1)
      if(!seen.has(room)){path=route;break}
      if(checked.has(room))continue
      checked.add(room)
      for(const to of graph[room])queue.push([...route,to])
     }
     assert(path,'Unreachable room in '+hash)
     for(const room of path.slice(1)){
      await passage(room)
      current=room
      seen.add(room)
     }
    }
   }
   await outside()
  }
  for(const [name,routes] of [['TerraCave',[114,115,116,118]],['MarineCave',[105,125,127,129]]]){
   for(const route of routes){
    await goto(name+'@Route'+route)
    const read=()=>p.evaluate(()=>[testSites.door().route,testSites.door().side])
    const [where,first]=await read()
    assert.equal(where,'Route'+route)
    await enter(targets[name])
    await outside()
    await p.locator('#excursions button').click()
    await settle()
    assert.notEqual((await read())[1],first)
    await enter(targets[name])
    await outside()
   }
  }
  await goto('RusturfTunnel')
  assert.equal(await p.evaluate(()=>testSites.detail()),undefined)
  await goto('LilycoveRooftop')
  assert.equal(await p.evaluate(()=>testSites.visible.filter(o=>o.title==='Rooftop Sale Woman').length),1)
  await goto('TrainerHill')
  assert.equal(await p.evaluate(()=>testSites.cut()),undefined)
  assert.equal(await p.evaluate(()=>testSites.file()),'TrainerHill_Entrance')
  await p.locator('#excursions button').click()
  await settle()
  assert.equal(await p.evaluate(()=>testSites.file()),'Route111')
  await p.setViewportSize({width:390,height:844})
  await settle()
  await p.selectOption('#place',{label:'Artisan Cave'})
  await settle()
  await enter('ArtisanCave_1F')
  const stairs=p.getByRole('button',{name:'B1F',exact:true})
  await stairs.focus()
  await stairs.click()
  await p.setViewportSize({width:844,height:390})
  await settle()
  assert.equal(await p.evaluate(()=>testSites.detail()),'ArtisanCave_B1F')
  await outside()
  await p.evaluate(()=>document.querySelector('#fit').click())
  await p.evaluate(()=>document.querySelector('#plus').click())
  assert.equal(await p.evaluate(()=>testSites.detail()),undefined)
  assert.deepEqual(errors,[])
  console.log('30 location groups, 87 interiors, all weather sites, five Pokédex links, tides, floors and mobile return passed.')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
