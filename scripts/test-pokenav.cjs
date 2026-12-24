const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage({viewport:{width:830,height:590}})
 p.setDefaultTimeout(5000)
 await p.goto(process.argv[2]||'http://127.0.0.1:8767/',{waitUntil:'domcontentloaded'})
 for(const [width,height] of [[1280,800],[390,844]]){
 await p.setViewportSize({width,height})
 await p.click('#open-nav')
 const d=p.locator('#pokenav')
 const click=name=>d.getByRole('button',{name,exact:true}).click()

 await p.click('#open-match')
 await d.locator('.pn-leaders').waitFor()
 assert.equal(await d.locator('.pn-leaders button').count(),84)
 assert(await d.locator('.pn-leaders button').evaluateAll(rows=>rows.every(r=>r.querySelector('img'))))
 await d.locator('.pn-leaders img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())))
 assert.equal(await d.locator('select').count(),0)
 assert.equal(await d.locator('.pn-bar .mc-location').count(),0)
 for(const name of ['Abigail','Benjamin']){
  const trainer=d.locator('.pn-leaders button').filter({hasText:new RegExp('^'+name+'$')})
  await trainer.click()
  assert.equal(await trainer.locator('img').evaluate(i=>i.naturalWidth),14)
  assert.equal(await d.locator('.pn-profile .mc-location').textContent(),'Route 110')
 }

 for(let i=0;i<8;i++){
  await d.locator('.pn-leaders button').nth(i).click()
  assert.equal(await d.locator('.pn-party > *').count(),6)
  await d.locator('.pn-party img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())))
  assert(await d.locator('.pn-party img').evaluateAll(imgs=>imgs.length>0&&imgs.every(img=>img.complete&&img.naturalWidth===32)))
  assert(await d.locator('output').isHidden())
  await click('Call')
  for(let page=0;page<12;page++){
   assert(await d.locator('output').evaluate(e=>e.scrollHeight<=e.clientHeight+1))
   if(!await d.getByText('Next',{exact:true}).count())break
   await click('Next')
  }
  await click('Done')
 }
 await click('Back')
 await p.click('#open-ribbons')
 await d.locator('.pn-ribbons').waitFor()

 assert.equal(await d.locator('.pn-ribbons button').count(),32)
 await p.keyboard.press('ArrowRight')
 assert.equal(await d.locator('.pn-ribbons [aria-pressed=true]').count(),1)
 assert.equal(await d.locator('.aw-matrix button').count(),20)
 assert.equal(await d.locator('.aw-row button').count(),12)
 await d.locator('[data-award="6"]').focus()
 assert.match(await d.locator('.aw-copy').innerText(),/Beauty Ribbon/)
 assert.equal(await d.locator('.aw-links button').count(),1)
 await p.keyboard.press('ArrowDown')
 assert.equal(await d.locator('.pn-ribbons [aria-pressed=true]').getAttribute('data-award'),'10')
 await d.locator('[data-award="29"]').focus()
 assert.match(await d.locator('.aw-copy').innerText(),/Shadow Pokémon/)
 assert.equal(await d.locator('.aw-links button').count(),0)
 for(let id=25;id<=31;id++){
  await d.locator('[data-award="'+id+'"]').click()
  assert.equal(await d.locator('.aw-archive li').count(),64)
 }
 await d.locator('.aw-archive > summary').click()
 await d.locator('.aw-archive details summary').last().click()
 assert(await d.locator('.aw-archive li').last().isVisible())
 await d.locator('[data-award="29"]').click()
 assert.equal(await d.locator('.aw-archive[open]').count(),0)
 // Selecting an award must not trigger the curtain or the full results sequence.
 const stage=d.locator('.aw-stage')
 // A replays the selected award even after focus has left the ribbon grid.
 await d.locator('.aw-copy h2').click()
 await p.keyboard.press('a')
 await stage.locator('.aw-big').waitFor()
 await p.waitForTimeout(150)
 assert(await stage.evaluate(el=>el.classList.contains('celebrating')&&el.querySelector('.aw-big').getAnimations().length>0))
 await d.locator('[data-award="1"]').click()
 assert(!await stage.evaluate(el=>el.classList.contains('celebrating')))

 const curtain=()=>d.locator('.aw-curtain').evaluate(el=>el.getAnimations().length)
 for(const [id,kind] of [[0,'league'],[21,'tower'],[22,'victory'],[23,'museum'],[24,'market'],[31,'gift'],[1,'normal'],[2,'super'],[3,'hyper'],[4,'master']]){
  await d.locator('[data-award="'+id+'"]').click()
  assert.equal(await stage.getAttribute('data-kind'),kind)
  if(id===0||id>=21)assert.equal(await stage.evaluate(el=>getComputedStyle(el).backgroundSize),'cover')
  assert.equal(await curtain(),0)
 }
 await p.keyboard.press('a')
 assert.equal(await curtain(),1)
 await p.keyboard.press('ArrowDown')
 assert.equal(await curtain(),0)
 await d.locator('.aw-big').click()
 assert.equal(await curtain(),1)


 await p.keyboard.press('Escape')
 await p.keyboard.press('p')
 await p.locator('#library').click()
 const lib=p.frameLocator('#music-window iframe')
 await lib.locator('.tracklist nav button').first().waitFor()
 assert((await lib.locator('.tracklist nav button').count())>100)
 await lib.locator('#music-back').click()
 await p.waitForSelector('#music-window',{state:'hidden'})
 console.log('Passed',width)
 }
 }finally{await b.close()}
})()
