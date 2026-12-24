const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
  const url='http://127.0.0.1:8767/'
  await p.route(url,async route=>{
   const res=await route.fetch()
   const hook='window.eventsTest={sourceMaps,areas,visible,visitItem,objects,actorAt}'
   await route.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  await p.goto(url)
  await p.waitForFunction(()=>window.eventsTest)
  const events=await p.evaluate(()=>{
   const {sourceMaps,objects}=eventsTest
   return sourceMaps.flatMap(a=>objects[a.file].filter(o=>o.story||o.gifts||o.dexSpecies).map(o=>({
    file:a.file,x:o.x,y:o.y,title:o.title,mon:o.dexSpecies,gift:o.gifts?.[0],shown:a.objects.includes(o)
   })))
  })
  // Two cutscene starts occupy the cable-car station approach.
  const lake=events.filter(e=>e.file==='SootopolisCity'&&!e.shown)
  assert.deepEqual(lake.map(e=>e.title).sort(),['Groudon','Kyogre','Rayquaza'])
  assert.deepEqual(events.filter(e=>!e.shown&&!lake.includes(e)).map(e=>[e.file,e.y]),[['MtChimney-Peak',39],['MtChimney-Peak',39]])
  assert.equal(events.filter(e=>e.title==='Kecleon').length,12)
  assert(events.some(e=>e.file==='SlateportCity'&&e.title==='Team Aqua Grunt'))
  assert(events.some(e=>e.file==='MagmaHideout_4F'&&e.title.includes('Maxie')))
  assert(events.some(e=>e.file==='AquaHideout_B1F'&&e.title.includes('Aqua')))
  assert(!events.some(e=>e.file.startsWith('MtPyre')&&e.shown))
  for(const species of ['Lileep','Anorith','Beldum','Cyndaquil','Wynaut','Castform','Treecko','Electrode','Voltorb']){
   const event=events.find(e=>e.mon===species||e.gift===species)
   assert(event?.shown,species)
   await p.evaluate(e=>{
    const area=eventsTest.areas.find(a=>a.file===e.file)
    eventsTest.visitItem({...e,area})
   },event)
   await p.waitForTimeout(700)
   const xy=await p.evaluate(e=>{
    const {visible,actorAt,objects}=eventsTest
    const v=visible.find(v=>v.object===objects[e.file].find(o=>o.x===e.x&&o.y===e.y&&o.title===e.title))
    if(!v)return null
    const {left,top}=document.querySelector('#scene').getBoundingClientRect()
    for(const i of [3,2,4,1,5])for(const j of [3,2,4,1,5]){
     const x=v.l+v.w*i/6,y=v.t+v.h*j/6
     if(actorAt(x,y)===v)return [left+x,top+y]
    }
   },event)
   assert(xy,species)
   await p.mouse.click(...xy)
   if(event.gift)await p.locator('#gift-links button').first().click({timeout:2000})
   await p.waitForSelector('#dex-name',{timeout:2000})
   assert.equal(await p.textContent('#dex-name'),species.toUpperCase())
   console.log(species)
   await p.keyboard.press('Escape')
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
