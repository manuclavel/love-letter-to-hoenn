// Run while both local servers are listening. Requires Playwright and Chrome.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 const errors=[]
 try{
  for(const [width,height,touch] of [[1366,800,false],[390,844,true],[740,360,true]]){
   const page=await browser.newPage({viewport:{width,height},hasTouch:touch,reducedMotion:'reduce'})
   page.setDefaultTimeout(20000)
   page.on('pageerror',e=>errors.push(e.message))
   page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
   const activate=locator=>touch?locator.tap():locator.click()
   const press=id=>activate(page.locator('#'+id))
   const pick=async (id,name)=>{
    await press(id)
    await activate(page.locator('#emerald-picker').getByRole('option',{name,exact:true}))
    assert.equal(await page.locator('#emerald-picker').count(),0)
   }
   const layout=async()=>{
    assert.doesNotMatch(await page.title(),/\u00b7/)
    assert.doesNotMatch(await page.locator('body').innerText(),/\u00b7/)
    assert.doesNotMatch((await page.locator('option').allTextContents()).join(''),/\u00b7/)
    assert.deepEqual(await page.evaluate(async()=>{
     await document.fonts.ready
     const failed=[...document.fonts].filter(f=>f.status==='error').map(f=>f.family)
     if(document.documentElement.scrollWidth>innerWidth)failed.push('overflow')
     if(!document.fonts.check('32px Emerald'))failed.push('Emerald')
     return failed
    }),[])
   }
   await page.goto('http://127.0.0.1:8767/')
   await page.waitForFunction(()=>document.querySelector('#track').textContent)
   await layout()
   await page.fill('#volume','0')
   await pick('place','Petalburg City')
   await page.waitForFunction(()=>document.querySelector('#sign').style.backgroundImage.includes('sign-brick.png'))
   assert.equal(await page.getAttribute('#play','aria-label'),'Pause')
   await press('play')
   assert.equal(await page.getAttribute('#play','aria-label'),'Play')
   await press('controls-trigger')
   await activate(page.locator('[data-action=fit]'))
   assert.equal(await page.locator('#objects').count(),0)
   assert.equal(await page.locator('#motion').count(),0)
   await press('place')
   await page.keyboard.press('Escape')
   assert.equal(await page.locator('#emerald-picker').count(),0)
   await page.goto('http://127.0.0.1:8765/')
   await page.waitForSelector('nav button')
   await layout()
   assert.equal(await page.locator('nav button').count(),136)
   await page.fill('#volume','0')
   const disc=await page.locator('nav button span').evaluateAll(nodes=>nodes.filter(n=>n.textContent.startsWith('1-')).length)
   await pick('filter','Disc 1')
   assert.equal(await page.locator('nav button:visible').count(),disc)
   await page.fill('#search','Littleroot Town')
   assert.match(await page.locator('nav button:visible b').first().textContent(),/Littleroot/)
   assert(await page.locator('nav button:visible').count()<disc)
   await press('locate')
   assert.equal(await page.locator('nav button:visible').count(),136)
   await page.close()
   console.log(width,height,'passed')
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
