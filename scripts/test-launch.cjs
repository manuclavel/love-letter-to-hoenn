// Run against the exported Pages site. Install the selected Playwright engines first.
const engines=require('playwright')
const assert=require('node:assert/strict')
const origin=process.env.MAP_ORIGIN||'http://127.0.0.1:8873'
async function check(name){
 const browser=await engines[name].launch(name==='chromium'?{channel:'chrome'}:{})
 try{
  for(const width of [390,1366]){
   const page=await browser.newPage({viewport:{width,height:820},hasTouch:width<500,reducedMotion:'reduce'})
   const errors=[]
   page.on('pageerror',e=>{errors.push(e.message);console.error(name,e.message)})
   page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
   page.setDefaultTimeout(15000)
   await page.goto(origin+'/#SootopolisCity')
   await page.waitForSelector('#startup',{state:'detached'})
   await page.click('#lake-event')
   await page.waitForSelector('#lake-event[aria-pressed=true]')
   await page.click('#lake-event')
   await page.click('#menu-trigger')
   await page.click('#open-dex')
   await page.waitForSelector('.dex-heading')
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await page.goto(origin+'/library/')
   await page.waitForFunction(()=>document.body.innerText.includes('Littleroot'))
   assert.deepEqual(errors,[])
   console.log(name,width,'map, event, Pokédex and library passed')
   await page.close()
  }
 }finally{await browser.close()}
}
;(async()=>{
 for(const engine of (process.env.ENGINES||'chromium,webkit,firefox').split(',')){
  try{await check(engine)}catch(e){console.error(engine,e);process.exitCode=1}
 }
})()
