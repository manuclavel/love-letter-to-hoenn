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
  await p.keyboard.press('c')
  assert.equal(await q('.mv-group').count(),18)
  assert.equal(await q('#move-dex .pocket,#move-dex [data-mode]').count(),0)
  assert.equal(await q('.mv-list button').count(),354)
  await p.keyboard.press('Home')
  const first=await q('#move-dex h2').innerText()
  await p.keyboard.press('PageDown')
  assert.notEqual(await q('#move-dex h2').innerText(),first)
  await p.keyboard.press('PageUp')
  assert.equal(await q('#move-dex h2').innerText(),first)
  await p.keyboard.press('ArrowRight')
  assert.equal(await q('.mv-heading img').getAttribute('alt'),await q('.mv-group').nth(1).getAttribute('aria-label'))
  await p.keyboard.press('c')
  assert.equal(await q('.mv-group').count(),18)
  for(const name of ['Tackle','Ember','Water Gun','Thunderbolt','Psychic','Earthquake','Surf','Fly','Transform','Hyper Beam','Future Sight','Doom Desire','Hail','Rain Dance','Sunny Day','Sandstorm','Follow Me','Blizzard','Perish Song','Helping Hand','Baton Pass']){
   await q('#move-dex input[type=search]').fill(name)
   await click('.mv-list [data-move='+name.toUpperCase().replace(' ','_')+']')
   await p.waitForSelector('#move-dex article button:enabled')
   assert.match(await q('#move-dex article button').innerText(),/Stop/)
  }
  await click('#move-dex article button')
  assert.match(await q('#move-dex article button').innerText(),/Replay/)
  await click('#move-dex article button')
  assert.match(await q('#move-dex article button').innerText(),/Stop/)
  await p.setViewportSize({width:390,height:844})
  const layout=()=>q('#move-dex').evaluate(d=>['.mv-top','.mv-switch','.mv-book','.mv-detail'].map(s=>{
   const el=d.querySelector(s)
   return [el.offsetTop,el.offsetHeight]
  }))
  const initial=await layout()
  await q('#move-dex input[type=search]').fill('Volt Tackle')
  assert.equal(await q('.mv-book .directory-slider').isVisible(),true)
  assert.deepEqual(await layout(),initial)
  await p.waitForSelector('#move-dex article button:enabled')
  assert.equal(await q('#move-dex canvas').count(),1)
  assert.match(await q('#move-dex h2').innerText(),/Volt Tackle/i)
  assert.equal(await q('#move-dex').evaluate(d=>d.scrollWidth>d.clientWidth+1),false)
  await q('#move-dex input[type=search]').fill('zzzzzz')
  assert.equal(await q('.mv-clear').isVisible(),true)
  assert.equal(await q('.mv-filter').textContent(),'Type')
  assert.deepEqual(await layout(),initial)
  await click('.mv-filter')
  await p.keyboard.press('ArrowDown')
  await p.keyboard.press('a')
  assert.equal(await q('.mv-types').isVisible(),false)
  assert.equal(await q('.mv-list button').count(),354)
  assert.equal(await q('.mv-filter').textContent(),'BUG')
  for(const [width,height] of [[320,568],[520,400],[720,560],[844,390],[1280,840]]){
   await p.setViewportSize({width,height})
   await q('#move-dex input[type=search]').fill('')
   await q('.mv-list').evaluate(list=>{
    const row=list.querySelector('[data-move=TACKLE]')
    list.scrollTop=row.offsetTop
   })
   assert.ok(await q('.mv-list').evaluate(list=>{
    const label=list.querySelector('[data-move=TACKLE]').parentElement.firstElementChild
    return Math.abs(label.getBoundingClientRect().top-list.getBoundingClientRect().top-list.clientTop)<1
   }),'Pinned type at '+width)
   await q('#move-dex input[type=search]').fill('Tackle')
   await p.waitForSelector('#move-dex article button:enabled')
   const battle=await layout()
   for(const selector of ['.mv-top','.mv-switch']){
    assert.equal(await q('#move-dex '+selector).evaluate(el=>getComputedStyle(el).backgroundImage),'none')
   }
   assert.ok(await q('#move-dex section').evaluate(el=>el.scrollHeight<=el.clientHeight+1))
   await click('.mv-switch [data-step="1"]')
   assert.deepEqual(await layout(),battle)
   await click('.mv-switch [data-step="-1"]')
   assert.deepEqual(await layout(),battle)
  }
  assert.deepEqual(errors,[])
  console.log('Move Dex browser checks passed')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
