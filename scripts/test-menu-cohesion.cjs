// Run with the local atlas and music servers online.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const p=await browser.newPage({reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  await p.goto('http://127.0.0.1:8767/',{waitUntil:'domcontentloaded'})
  const open=async id=>{await p.click('#menu-trigger');await p.click('#'+id)}
  const sizes=[[1280,800],[844,390],[320,640],[390,844]]
  const check=async()=>{
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
   const fine=await p.locator('dialog[open]').last().evaluate(d=>{
    const b=d.getBoundingClientRect()
    return b.top>=0&&b.left>=0&&b.right<=innerWidth&&b.bottom<=innerHeight&&
      d.scrollWidth<=d.clientWidth+1&&d.scrollHeight<=d.clientHeight+1||[d.id,innerWidth,innerHeight,b.toJSON(),d.scrollWidth,d.clientWidth,d.scrollHeight,d.clientHeight]
   })
   assert.equal(fine,true,'Menu must fit viewport '+JSON.stringify(fine))
  }
  const key=k=>p.keyboard.press(k)
  const close=async()=>{await key('Escape');await p.waitForSelector('dialog[open]',{state:'hidden'})}
  await open('open-dex')
  await p.waitForSelector('#dex-find-toggle')
  for(const [width,height] of sizes){
   await p.setViewportSize({width,height})
   for(const name of ['info','area','cry','size']){
    assert.equal(await p.getAttribute('.pokedex','data-tab'),name)
    await check()
    await key('ArrowRight')
   }
   if(width<=390)await p.click('#dex-picker')
   const names=p.locator('.dex-row span:last-child')
   assert.equal(await names.count(),386)
   assert.ok(await names.evaluateAll(ns=>ns.every(n=>n.getBoundingClientRect().right<=document.querySelector('#dex-list').getBoundingClientRect().right+1)))
   if(width<=390)await p.click('#dex-picker')
  }
  await key('s')
  await p.fill('#dex-search','xyzzy')
  assert.ok(await p.isVisible('#dex-empty'))
  await p.fill('#dex-search','ralts')
  await key('Enter')
  assert.equal(await p.textContent('#dex-name'),'RALTS')
  await key('ArrowRight')
  await p.waitForSelector('#dex-map')
  await close()
  await open('open-berries')
  await p.waitForSelector('.tag-art')
  for(const [width,height] of [[568,320],[667,375]]){
   await p.setViewportSize({width,height})
   await check()
   const tag=await p.locator('.tag-window').boundingBox()
   const blend=await p.locator('.notes button').boundingBox()
   assert(tag.y+tag.height<=height&&tag.x+tag.width<=blend.x&&blend.y+blend.height<=height,
     'Short landscape screens must fit both the swipeable tag and blend action')
  }
  for(const [width,height] of sizes){
   await p.setViewportSize({width,height})
   for(const name of ['tag','grow','blend','case']){
    await p.waitForSelector('#berry-dex[data-page='+name+']')
    await check()
    await key('ArrowRight')
   }
  }
  await close()
  await p.click('#play')
  await open('library')
  const music=p.frameLocator('#music-window iframe')
  await music.locator('#scene[href*="#LittlerootTown"]').waitFor()
  for(const [width,height] of sizes){
   await p.setViewportSize({width,height})
   await check()
   assert.ok(await music.locator('#music-back').isVisible())
   assert.ok(await music.locator('#play').isVisible())
  }
  await music.locator('nav button').nth(5).click()
  await music.locator('#play[aria-label=Pause]').waitFor()
  await p.waitForSelector('#play[aria-label=Play]')
  await music.locator('#music-back').click()
  await p.waitForSelector('#play[aria-label=Pause]')
  for(const id of ['open-match','open-ribbons','open-card']){
   await open(id)
   await p.waitForSelector('#pokenav[open]')
   if(id==='open-ribbons'){
    await p.setViewportSize({width:320,height:568})
    await p.waitForSelector('.pn-ribbons button img')
    await check()
    assert(await p.locator('.pn-ribbons button img').evaluateAll(imgs=>imgs.every(img=>
     img.clientHeight<=img.parentElement.clientHeight+1&&img.clientWidth<=img.parentElement.clientWidth+1
    )), 'Each ribbon should fit inside its button')
   }
   for(const [width,height] of sizes){
    await p.setViewportSize({width,height})
    await check()
   }
   await close()
  }
  assert.deepEqual(errors,[])
  console.log('Menu layout, tabs, search, music link and soundtrack handoff passed')
 }finally{await browser.close()}
})()
