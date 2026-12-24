const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const origin=process.env.MAP_ORIGIN||'http://127.0.0.1:8767'
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1366,height:840},hasTouch:true})
  const errors=[],requested=[]
  p.on('pageerror',err=>errors.push(err.message))
  p.on('request',r=>{if(r.url().endsWith('.bin'))requested.push(r.url().split('/').pop())})
  p.setDefaultTimeout(7500)
  await p.goto(origin+'/#pokedex/160/cry')
  const play=p.locator('#dex-listen')
  await play.waitFor()
  assert.equal(requested.length,0)
  const press=async()=>{
   await play.tap()
   await p.waitForSelector('#dex-listen[aria-pressed=true]')
  }
  await press()
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/crytest.png'})
  await p.keyboard.press('ArrowDown')
  assert.equal(await play.getAttribute('aria-pressed'),'false')
  await p.keyboard.press('a')
  await p.waitForSelector('#dex-listen[aria-pressed=true]')
  await p.waitForSelector('#dex-listen[aria-pressed=false]')
  await p.setViewportSize({width:390,height:844})
  await p.evaluate(()=>location.hash='pokedex/386/cry')
  await p.waitForSelector('[aria-label="Play Deoxys cry"]')
  await press()
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/cryphone.png'})
  await p.click('#dex-tab-size')
  assert.equal(await play.getAttribute('aria-pressed'),'false')
  assert.deepEqual(requested,['cries-153.bin','cries-161.bin','cries-385.bin'])
  await p.click('#dex-tab-cry')
  await press()
  await p.keyboard.press('Escape')
  // Back restores the preceding Dex entry when a second hash was opened.
  await p.waitForSelector('[aria-label="Play Sentret cry"]')
  await p.keyboard.press('Escape')
  await p.waitForSelector('.pokedex',{state:'hidden'})
  await p.waitForFunction(()=>document.querySelector('#dex-listen').getAttribute('aria-pressed')==='false')
  const count=await p.evaluate(async()=>{
   const audio=new AudioContext()
   const {entries}=await (await fetch('/pokedex/entries.json')).json()
   for(let i=0;i<entries.length;i+=8){
    await Promise.all(entries.slice(i,i+8).map(async mon=>{
     const [file,start,end]=mon.cry
     const bytes=await (await fetch('/pokedex/'+file)).arrayBuffer()
     const clip=await audio.decodeAudioData(bytes.slice(start,end))
     assertSound(clip,mon)
    }))
   }
   function assertSound(clip,mon){
    if(clip.duration<=0||!clip.getChannelData(0).some(sample=>Math.abs(sample)>.01))throw Error(mon.key)
   }
   await audio.close()
   return entries.length
  })
  assert.equal(count,386)
  assert.deepEqual(errors,[])
  console.log('All 386 cries decoded. On-demand playback, mobile, keyboard, stop on entry change, tab change and close passed.')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
