// Run from the repository root with the local map server, Chrome and Playwright.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const origin=process.env.MAP_ORIGIN||'http://127.0.0.1:8767'
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1366,height:800},reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
  p.setDefaultTimeout(12000)
  await p.route(origin+'/',async route=>{
   const res=await route.fetch()
   const hook=`window.testAtlas={view:()=>[selected,x,y,z],file:()=>areas[selected].file,
    visible:()=>visible.filter(o=>o.pokemon),play:()=>current?.key,playing:()=>playing}`
   await route.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  const checkHeading=async page=>{
   const title=page.locator('.dex-heading')
   const logo=await title.boundingBox()
   assert.equal(await title.textContent(),'POKéDEX')
   assert(await title.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
   assert.equal(await page.locator('#dex-count').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)')
   const neighbors=await page.locator('.dex-caption :is(button,#dex-count):visible').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().toJSON()))
   for(const n of neighbors)assert(n.right<=logo.x+1||n.left>=logo.x+logo.width-1,'Overlapping Pokédex title')
  }
  const checkFrame=async page=>{
   const layout=await page.evaluate(()=>{
    const dialog=document.querySelector('dialog.pokedex'),root=document.scrollingElement
    const box=s=>dialog.querySelector(s).getBoundingClientRect()
    const mid=r=>r.y+r.height/2
    const list=box('#dex-list'),entry=box('.dex-entry'),tab=box('.dex-tabs'),panel=box('[role=tabpanel]:not([hidden])')
    const row=box('[aria-selected=true].dex-row')
    const reel=dialog.querySelector('.dex-reel')
    const first=reel.firstElementChild.getBoundingClientRect(),last=reel.lastElementChild.getBoundingClientRect()
    const expected=Math.min(0,Math.max(list.height-(last.bottom-first.top),mid(list)-list.top-(mid(row)-first.top)))
    const stacked=dialog.querySelector('#dex-area:not([hidden])')&&dialog.querySelector('#dex-picker').offsetWidth>0
    const contentHeight=stacked?Math.min(entry.width*1.02,innerHeight-242):entry.width*.6
    return {
     fixed:dialog.scrollHeight<=dialog.clientHeight+1&&!dialog.scrollTop&&!root.scrollTop&&
       root.scrollHeight<=innerHeight+1&&dialog.getBoundingClientRect().bottom<=innerHeight,
     singleBackground:getComputedStyle(dialog).backgroundImage==='none',
     ratio:Math.abs(tab.height-Math.min(40,entry.width/15))<1&&
       Math.abs(entry.height-tab.height-contentHeight-parseFloat(getComputedStyle(dialog).getPropertyValue('--step')))<1&&
       Math.abs(panel.width-entry.width)<1,
     positioned:(!list.width&&dialog.querySelector("#dex-picker").offsetWidth>0)||Math.abs(first.top-list.top-expected)<1&&row.top>=list.top-1&&row.bottom<=list.bottom+1
    }
   })
   assert.deepEqual(layout,{fixed:true,singleBackground:true,ratio:true,positioned:true},JSON.stringify([page.viewportSize(),layout]))
  }
  const hit=async name=>{
   await p.waitForFunction(title=>testAtlas.visible().some(o=>o.title===title),name)
   const {l,t,w,h}=await p.evaluate(title=>testAtlas.visible().find(o=>o.title===title),name)
   const box=await p.locator('#scene').boundingBox()
   return [box.x+l+w/2,box.y+t+h/2]
  }
  const go=async file=>p.waitForFunction(f=>testAtlas.file()===f,file)
  const close=()=>p.waitForSelector('.pokedex',{state:'hidden'})
  await p.goto(origin+'/#SouthernIsland')
  await p.waitForFunction(()=>window.testAtlas)
  await p.mouse.click(...await hit('Latios'))
  await p.waitForSelector('#dex-name')
  await checkHeading(p)
  assert.equal(await p.textContent('#dex-name'),'LATIOS')
  assert.equal(await p.locator('.dex-row').count(),386)
  await p.evaluate(()=>document.fonts.ready)
  const clipped=await p.locator('.dex-row span:last-child').evaluateAll(names=>{
   const right=document.querySelector('#dex-list').getBoundingClientRect().right
   return names.filter(n=>n.getBoundingClientRect().right>right+1||n.scrollWidth>n.clientWidth+1).map(n=>n.textContent)
  })
  assert.deepEqual(clipped,[],'All names must fit the narrower list')
  await p.keyboard.press('Escape')
  await close()
  await p.waitForURL('**/#SouthernIsland')
  await p.mouse.move(...await hit('Latias'))
  await p.mouse.down()
  await p.mouse.move(400,265,{steps:4})
  await p.mouse.up()
  assert.equal(await p.locator('dialog[open]').count(),0)
  const camera=await p.evaluate(()=>testAtlas.view())
  await p.keyboard.press('d')
  await p.click('#dex-close')
  await p.waitForURL('**/#SouthernIsland')
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  assert.deepEqual(await p.evaluate(()=>testAtlas.view()),camera)
  console.log('Sprite clicks, drag suppression and preserved camera passed')
  await p.keyboard.press('d')
  const search=async (term,page=p)=>{
   if(!await page.isVisible('#dex-search'))await page.click('#dex-find-toggle')
   await page.fill('#dex-search',term)
   if(await page.isVisible('#dex-picker'))
    await page.locator('#dex-search').press('Enter')
  }
  await search('ralts')
  await p.click('#dex-clear')
  const picked=()=>p.locator('.dex-row[aria-selected=true] .dex-n').textContent()
  await p.locator('.dex-row[aria-selected=true]').focus()
  for(const [key,num] of [['ArrowDown','281'],['PageUp','274'],['PageDown','281'],['ArrowUp','280'],
                         ['End','386'],['ArrowDown','386'],['Home','001'],['ArrowUp','001']]){
   await p.keyboard.press(key)
   assert.equal(await picked(),num)
   await checkFrame(p)
  }
  await p.locator('#dex-list').hover()
  await p.mouse.wheel(0,12)
  await p.waitForFunction(()=>document.querySelector('.dex-row[aria-selected=true] .dex-n').textContent==='002')
  await p.mouse.wheel(0,480)
  await p.waitForFunction(()=>document.querySelector('.dex-row[aria-selected=true] .dex-n').textContent==='014')
  await p.mouse.wheel(0,-480)
  await p.waitForFunction(()=>document.querySelector('.dex-row[aria-selected=true] .dex-n').textContent==='002')
  await p.locator('#dex-info').hover()
  await p.mouse.wheel(0,480)
  await checkFrame(p)
  assert.equal(await picked(),'002')
  await search('ralts')
  console.log('Fixed frame, D-pad paging, endpoints and wheel selection passed')
  assert.equal(await p.textContent('#dex-height'),'0.4 m')
  assert.equal(await p.textContent('#dex-weight'),'6.6 kg')
  await p.click('#dex-tab-size')
  await p.click('#dex-trainer')
  assert.match(await p.textContent('#dex-trainer'),/BRENDAN/)
  await p.click('#dex-tab-area')
  assert.match(await p.textContent('#dex-places'),/4%/)
  const map=await p.locator('#dex-map').boundingBox()
  const table=await p.locator('#dex-places').boundingBox()
  assert.ok(map.width>1.8*table.width&&map.x+map.width<table.x,'The desktop map should dominate the Area screen')
  assert.ok(Math.abs(map.height-map.width*.6)<1,'The region map must keep its native proportions')
  const controls=await p.locator('.dex-step').boundingBox()
  assert.ok(controls.y>=map.y+map.height&&controls.x+controls.width<table.x)
  assert.ok(Math.abs(controls.y+controls.height-table.y-table.height)<1)
  assert.equal(await p.locator('#dex-portrait').evaluate(e=>e.style.backgroundPosition),
   await p.locator('#dex-front').evaluate(e=>e.style.backgroundPosition))
  await p.click('.dex-place[href="#Route102"]')
  await close()
  await go('Route102')
  assert.equal(await p.getAttribute('#play','aria-label'),'Play')
  await p.goBack()
  await p.waitForSelector('#dex-area')
  assert.equal(await p.inputValue('#dex-search'),'ralts')
  await search('360')
  assert.equal(await p.locator('a[href="#MirageIsland"]').count(),0)
  await p.click('#dex-special')
  assert.equal(await p.locator('.dex-place[href="#MirageIsland"]').count(),1)
  await p.click('.dex-place[href="#MirageIsland"]')
  await go('Route130')
  await p.goBack()
  await p.waitForSelector('.dex-place[href="#MirageIsland"]')
  await search('386')
  await p.click('#dex-special')
  await p.click('.dex-place[href="#BirthIsland"]')
  await go('BirthIsland_Exterior')
  await close()
  console.log('Ralts, trainer switching, paused links, Wynaut and Deoxys passed')
  await p.fill('#volume','0')
  await p.click('#play')
  await p.waitForFunction(()=>testAtlas.play())
  const track=await p.evaluate(()=>testAtlas.play())
  await p.keyboard.press('d')
  await p.click('#dex-tab-info')
  await search('280')
  assert.equal(track,await p.evaluate(()=>testAtlas.play()))
  await p.click('#dex-tab-area')
  await p.click('#dex-places [href="#Route102"]')
  await go('Route102')
  await p.waitForFunction(k=>testAtlas.play()!==k,track)
  assert.equal(await p.getAttribute('#play','aria-label'),'Pause')
  await p.click('#play')
  await p.keyboard.press('d')
  await p.click('#dex-tab-info')
  await search('nidoran')
  assert.equal(await p.locator('.dex-row').count(),2)
  await p.click('#dex-clear')
  await p.selectOption('#dex-region','hoenn')
  assert.equal(await p.locator('.dex-row').count(),202)
  await search('029')
  assert.equal(await p.textContent('#dex-name'),'RALTS')
  await search('zzzz')
  assert.ok(await p.isVisible('#dex-empty'))
  await p.click('#dex-clear')
  await p.selectOption('#dex-region','national')
  await p.selectOption('#dex-sort','height')
  assert.match(await p.locator('.dex-row').first().textContent(),/Wailord/)
  await p.selectOption('#dex-sort','number')
  await p.click('#dex-find-toggle')
  console.log('Audio continuity, sorting and searching passed')
  const audit=await p.evaluate(async()=>{
   await document.fonts.ready
   const results=[]
   const measure=(id)=>document.querySelector('#dex-'+id).getBoundingClientRect()
   for(const btn of document.querySelectorAll('.dex-row')){
    btn.click()
    const info=measure('info'),description=measure('description')
    if(description.width>info.width*.97||description.bottom>info.bottom+1||
      measure('category').right>info.right||measure('name').right>info.right||
      measure('weight').right>measure('print').left&&measure('print').width)
     results.push(btn.textContent)
   }
   return results
  })
  assert.deepEqual(audit,[])
  const data=await p.evaluate(()=>fetch('/pokedex/entries.json').then(r=>r.json()))
  const targets=Array.from(new Set(data.entries.flatMap(m=>m.areas).map(r=>r.target).filter(Boolean)))
  const aliases={SouthernIsland:'SouthernIsland-1',BirthIsland:'BirthIsland_Exterior',MewForest:'FarawayIsland_Interior',
   SkyPillar:'SkyPillar(Exterior)',AbandonedShip:'AbandonedShip_Deck',MirageIsland:'Route130',MtPyre:'MtPyre-Peak(2)',Route111Desert:'Route111'}
  for(const hash of targets){
   const file=aliases[hash]||hash
   await p.evaluate(h=>location.hash=h,hash)
   const actual=await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(testAtlas.file())))))
   assert.equal(actual,file,hash+' resolved to '+actual+' instead of '+file)
  }
  console.log('All 386 info panels and '+targets.length+' atlas destinations passed')
  await p.close()
  for(const [width,height] of [[320,568],[390,844],[568,320],[740,360],[815,500],[1024,768],[1280,611]]){
   const q=await b.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'})
   q.on('pageerror',e=>errors.push(e.message))
   q.setDefaultTimeout(12000)
   await q.goto(origin+'/#pokedex/280/info')
   await q.waitForSelector('#dex-info')
   await checkHeading(q)
   const frame=await q.locator('.pokedex').boundingBox()
   for(const tab of ['info','size','cry','area']){
    await q.tap('#dex-tab-'+tab)
    await checkFrame(q)
    const current=await q.locator('.pokedex').boundingBox()
    if(tab==='area'&&await q.isVisible('#dex-picker')){
     const map=await q.locator('#dex-map').boundingBox(),places=await q.locator('#dex-places').boundingBox()
     assert.ok(map.height>0&&places.height>0&&map.y+map.height<=places.y,'Stacked map must clear the encounter list')
    }else assert.ok(Math.abs(frame.height-current.height)<1,tab+' shifted the frame')
    const result=await q.evaluate(()=>[...document.querySelectorAll('dialog,.dex-body,.dex-entry,#dex-places,.dex-tabs,.atlas-links,header,body')].filter(el=>el.scrollWidth>el.clientWidth+1).map(e=>[e.className,e.id,e.scrollWidth,e.clientWidth]))
    assert.deepEqual(result,[],width+'px '+tab+' overflow: '+JSON.stringify(result))
   }
   await search('129',q)
   const encounters=q.locator('.dex-encounters')
   assert.deepEqual(await encounters.locator('thead th').allTextContents(),['Method','Level','Chance'])
   const route=encounters.locator('tbody').filter({has:q.locator('a[href="#Route102"]')})
   assert.equal(await route.locator('.dex-place').count(),1)
   assert.deepEqual(await route.locator('tr').evaluateAll(rows=>rows.slice(1).map(r=>[...r.cells].map(c=>c.textContent))),
    [['Old Rod','Lv. 5–10','70%'],['Good Rod','Lv. 10–30','60%']])
   assert.ok(await encounters.evaluate(t=>t.parentElement.scrollWidth<=t.parentElement.clientWidth+1))
   await search('360',q)
   await q.tap('#dex-special')
   assert.doesNotMatch(await q.textContent('#dex-places'),/\u00b7/)
   assert.equal(await q.locator('.dex-place[href="#MirageIsland"]').textContent(),'Mirage Island, Route 130')
   await checkFrame(q)
   assert.ok(await q.locator('#dex-places').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
   await search('280',q)
   await q.tap('.dex-place[href="#Route102"]')
   await q.waitForURL('**/#Route102')
   await q.close()
  }
  assert.deepEqual(errors,[])
  console.log('Phone, landscape and tablet navigation passed')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
