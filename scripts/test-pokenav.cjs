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
