// Run against scripts/map_server.py with Playwright available.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')

async function check(){
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:1180,height:850}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  const q=s=>page.locator(s)
  const click=s=>q(s).click(),key=k=>page.keyboard.press(k)
  const row=mode=>'#weather-menu [data-weather="'+mode+'"]'
  const mode=()=>q('#weather-button').getAttribute('data-weather')
  const assets=page.waitForResponse(r=>r.url().endsWith('/interface/weather.json'))
  await page.goto('http://127.0.0.1:8767/#Route111Desert')
  await page.waitForSelector('#weather-button')
  const pack=await (await assets).json()
  assert.equal(pack.crisis.length,13)
  assert.equal(pack.drought.length,6)
  for(const name of ['rain','thunderstorm','downpour']){
   const [rate,pcm,start,end]=pack.sounds[name]
   assert(start>0&&end>start&&end<=Buffer.from(pcm,'base64').length/(rate*2)+.001)
  }
  await page.waitForFunction(()=>document.querySelector('#weather-menu button span').style.backgroundImage.includes('data:image'))
  assert.equal(await mode(),'regional')
  await key('v')
  assert.equal(await q('#weather-menu button').count(),4)
  assert.equal(await q('#weather-menu :focus').textContent(),'REGIONAL')
  await key('ArrowDown')
  await key('b')
  assert.equal(await mode(),'regional')
  await key('v')
  await key('ArrowDown')
  await key('a')
  assert.equal(await mode(),'rain')
  const icons=new Set()
  const sun=await q('#weather-button svg').innerHTML()
  for(const name of ['rain','drought','crisis','regional']){
   await click('#weather-button')
   await click(row(name))
   assert.equal(await mode(),name)
   assert(await q('#weather-menu').isHidden())
   const url=await q(row(name)+' span').evaluate(el=>el.style.backgroundImage)
   assert.equal(await q('#weather-button svg').innerHTML(),sun)
   assert(url.includes(pack.icons[name]),name)
   icons.add(url)
  }
  assert.equal(icons.size,4)
  assert.equal(await q('#play').getAttribute('aria-label'),'Play')
  // The keyboard guide is optional on builds with the compact toolbar.
  if(await q('[data-action="weather-button"]').count()){
   await key('/')
   await click('[data-action="weather-button"]')
   await q('#weather-menu').waitFor({state:'visible'})
   await key('Escape')
  }
  for(const [width,height] of [[1180,850],[390,844],[320,590],[844,390]]){
   await page.setViewportSize({width,height})
   await key('v')
   assert(await q('#weather-menu').evaluate(a=>a.scrollWidth<=a.clientWidth+1&&a.getBoundingClientRect().top>=0))
   await key('End')
   await key('Enter')
   assert.equal(await mode(),'crisis')
   assert(await q('#weather-menu').isHidden())
  }
  assert.deepEqual(errors,[])
  console.log('Sun button, four weather choices and sprites, shortcuts, cancel and responsive layouts passed.')
 }finally{await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1})
