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
   const hook=`window.buildings={world,areas,caves,tracks,visible,badgeFor,sourceMaps,themes,
    detail:()=>detail?.ready&&detail.file,arrival:()=>arrival?.group.rooms[0].file,
    point:(u,v)=>[x+u*16*z,y+v*16*z],door:()=>arrival?.door,
    check(){return world.fronts.flatMap(front=>{
     const a=areas.find(a=>a.file===front.rooms[0]),group=caves.byRoom.get(a)
     return group.doors.flatMap(d=>{
      const [left,w,h]=front.bounds,issues=[]
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
       const gate=caves.find(16*(d.x-left+i),16*(d.y-j))
       if(gate?.group!==group)issues.push([a.file,i,j,gate?.group.label])
      }
      return issues
     })
    })}
   }`
   await r.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  await p.goto(url)
  await p.waitForFunction(()=>window.buildings)
  const audit=await p.evaluate(async()=>{
   await document.fonts.ready
   const {badgeFor,areas,sourceMaps,themes}=buildings
   const results={}
   for(const a of new Set([...sourceMaps,...areas])){
    const {theme,title}=badgeFor(a,a.name)
    if(!theme)throw Error('Missing badge material for '+a.file)
    results[a.file]=[theme,title]
   }
   return {results,themes}
  })
  for(const [file,style] of Object.entries({
   LilycoveCity_DepartmentStoreRooftop:'marble',TrainerHill_Roof:'marble',
   'MtChimney-Peak':'stone',AquaHideout_B1F:'stone',MagmaHideout_4F:'stone',
   Underwater_MarineCave:'stone2',ShoalCave_HighTideEntranceRoom:'stone',
   DesertUnderpass:'stone',Route125:'underwater',NewMauville_Inside:'marble'
  }))assert.equal(audit.results[file][0],style,file)
  const fronts=await p.evaluate(()=>buildings.world.fronts)
  assert.equal(fronts.length,156)
  assert.equal(fronts.flatMap(f=>f.rooms).length,184)
  assert.deepEqual(await p.evaluate(()=>{
   const {areas,caves}=buildings
   const base=areas.find(a=>a.file==='BattleFrontier')
   return [[72,-8],[68,-4],[76,-4],[67,-4],[77,-4],[77,45]].map(([x,y])=>
    caves.find(base.x+(x+.5)*16,base.y+(y+.5)*16)?.group.label)
  }),['Battle Tower','Battle Tower','Battle Tower',undefined,undefined,undefined])
  const issues=await p.evaluate(()=>buildings.check())
  if(issues.length)console.log('Overlaps',issues.slice(0,12))
  const generic=['House','Tree House','Floating House','Pokémon Center','Poké Mart','Rustboro Apartments','Battle Frontier Lounge']
  const badge=async front=>{
   const expected=front.cave?'stone':audit.themes[front.town.toLowerCase()]
   const title=generic.includes(front.label)?front.town.replace(/([a-z])([A-Z0-9])/g,'$1 $2'):front.label
   const actual=await p.locator('#sign').evaluate(el=>[el.textContent,el.style.backgroundImage,!el.hidden,el.scrollHeight<=el.clientHeight&&el.scrollWidth<=el.clientWidth])
   assert.deepEqual(actual,[title,'url("/interface/sign-'+expected+'.png")',true,true],front.rooms[0]+' '+JSON.stringify(actual))
  }
  const gyms=fronts.filter(f=>f.label.endsWith(' Gym'))
  assert.equal(gyms.length,8)
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const check=async(front,phone=false)=>{
   const [file]=front.rooms
   await p.evaluate(file=>location.hash=file,file)
   await p.waitForFunction(f=>buildings.arrival()===f,file)
   await settle()
   const box=await p.locator('#scene').boundingBox()
   const [u,v]=await p.evaluate(h=>{
    const d=buildings.door()
    return buildings.point(d.x,d.y-Math.min(2,h-1))
   },front.bounds[2])
   const [x,y]=[box.x+u,box.y+v]
   if(!phone){
    await p.mouse.move(x,y)
    assert.equal(await p.textContent('#tooltip'),front.label,file)
    await badge(front)
   }
   await p.mouse.click(x,y)
   await p.waitForFunction(f=>buildings.detail()===f,file)
   assert.equal(await p.locator('#excursions button').count(),file==='FallarborTown_MoveRelearnersHouse'?2:1)
   assert(await p.locator('#excursions span').innerText())
   if(file==='PetalburgCity_Gym'){
    const visit=async label=>{
     await p.locator('#passages').getByRole('button',{name:label,exact:true}).first().click()
     assert.equal(await p.locator('#place option:checked').textContent(),'Petalburg Gym, '+label)
    }

    await visit('Speed');await visit('Confusion');await visit('Strength');await visit('Norman')
    assert(await p.evaluate(()=>buildings.visible.some(o=>o.title==='Leader Norman')))
    for(const room of ['Strength','Confusion','Speed','Entrance'])await visit(room)
    await visit('Accuracy');await visit('Recovery');await visit('One-Hit KO')
    await visit('Recovery');await visit('Accuracy');await visit('Defense')
   }
   if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/'+file+'.png'})
   for(const room of front.rooms.slice(1)){
    const stairs=p.locator('#passages [data-target="'+room+'"]').first()
    await stairs.focus()
    await stairs.click()
    await p.waitForFunction(f=>buildings.detail()===f,room)
   }
   await p.getByRole('button',{name:'← Outside'}).click()
   await settle()
   assert.equal(await p.evaluate(()=>buildings.arrival()),file)
  }
  for(const f of fronts)try{await check(f)}catch(e){console.error(f.rooms[0]);throw e}
  await p.setViewportSize({width:390,height:844})
  await check(gyms[0],true)
  await check(gyms.at(-1),true)
  assert.deepEqual(issues,[])
  assert.deepEqual(errors,[])
  console.log(fronts.length,'entrances,',fronts.flatMap(f=>f.rooms).length,'rooms and mobile return passed.')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
