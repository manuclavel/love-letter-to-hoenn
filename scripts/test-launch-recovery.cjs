// Fault injection stays in the browser against the local preview.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage()
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(12000)
  let attempts=0
  await p.route('**/interface/sootopolis-storm.png',r=>++attempts===1?r.abort():r.continue())
  await p.goto('http://127.0.0.1:8767/#SootopolisCity')
  await p.waitForFunction(()=>!document.querySelector('#startup')||!document.querySelector('#startup button').hidden)
  assert.equal(attempts,2,'a single failed image should recover without a full reload')
  await p.waitForSelector('#lake-event')
  await p.evaluate(()=>location.hash='%broken')
  await p.waitForFunction(()=>location.hash==='#%broken')
  await p.click('#menu-trigger')
  await p.click('#open-card')
  await p.waitForSelector('.tc-actions')
  assert.deepEqual(errors,[])
  let failed=0
  await p.route('**/interface/sootopolis-ray.png',r=>{failed++;return r.abort()})
  await p.reload()
  await p.waitForSelector('#startup button')
  assert.equal(failed,2,'a missing file must not cause unbounded retries')
  await p.unroute('**/interface/sootopolis-ray.png')
  await p.click('#startup button')
  await p.waitForSelector('#startup',{state:'detached'})
  console.log('Transient image, malformed link and manual retry passed')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
