// Run against the local map server with Playwright and Chrome.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const p=await browser.newPage({viewport:{width:1280,height:840},reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(30000)
  const click=s=>p.click(s),q=s=>p.locator(s)
  await p.goto('http://127.0.0.1:8767/')
  await p.waitForSelector('#startup',{state:'hidden'})
  await click('#menu-trigger')
  await click('#open-moves')
  await p.waitForSelector('#move-dex article')
  assert.equal(await q('.mv-list button').count(),354)
  for(const name of ['Tackle','Ember','Water Gun','Thunderbolt','Psychic','Earthquake','Surf','Fly','Transform','Hyper Beam']){
   await q('#move-dex input').fill(name)
   await click('.mv-list [data-move='+name.toUpperCase().replace(' ','_')+']')
   await click('#move-dex article button:enabled')
   assert.match(await q('#move-dex article button').innerText(),/Stop/)
  }
  await p.setViewportSize({width:390,height:844})
  await q('#move-dex input').fill('Volt Tackle')
  assert.equal(await q('#move-dex canvas').count(),0)
  assert.match(await q('#move-dex h2').innerText(),/Volt Tackle/i)
  assert.equal(await q('#move-dex').evaluate(d=>d.scrollWidth>d.clientWidth+1),false)
  assert.deepEqual(errors,[])
  console.log('Move Dex browser checks passed')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
