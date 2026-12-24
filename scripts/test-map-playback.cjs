const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({reducedMotion:'reduce'})
  const url=process.env.MAP_ORIGIN||'http://127.0.0.1:8767'
  p.setDefaultTimeout(10000)
  await p.route(url+'/',async route=>{
   const response=await route.fetch()
   const hook=`window.playState=()=>[current?.key,trackKey,context?.state,playing]`
   await route.fulfill({response,body:(await response.text()).replace('</script>',hook+'</script>')})
  })
  await p.goto(url+'/#LittlerootTown')
  await p.waitForFunction(()=>window.playState?.()[1]==='1-05')
  await p.fill('#volume','0')
  await p.click('#play')
  await p.waitForFunction(()=>playState()[0]==='1-05')
  await p.click('#play')
  await p.waitForFunction(()=>playState()[2]==='suspended')
  await p.click('#play')
  await p.waitForFunction(()=>playState()[2]==='running'&&playState()[0]==='1-05')
  await p.click('#play')
  await p.waitForFunction(()=>playState()[2]==='suspended')
  let release
  const blocked=new Promise(r=>release=r)
  await p.route('**/*.flac',async r=>{await blocked;await r.continue()},{times:1})
  await p.click('#next-theme')
  await p.waitForFunction(()=>playState()[2]==='running'&&document.querySelector('#message').textContent.includes('Loading'))
  const duringLoad=await p.evaluate(()=>playState())
  release()
  assert.equal(duringLoad[0],undefined,'A paused location must stay silent during a different track download')
  await p.waitForFunction(()=>playState()[0]===playState()[1])
  console.log('Same-location resume and paused location switch passed')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
