const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1080,height:720},reducedMotion:'reduce'})
  const url='http://127.0.0.1:'+(process.env.MAP_PORT||8767)
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(8000)
  const check=async(label,track,silent,detail=false)=>{
   await p.waitForFunction(name=>document.querySelector('#place option:checked')?.textContent===name,label)
   assert.equal(await p.textContent('#track'),track)
   assert.equal(await p.isDisabled('#lines'),detail)
   assert.equal(await p.isDisabled('#play'),Boolean(silent))
   if(silent){
    assert.equal(await p.textContent('#artist'),silent)
    assert.equal(await p.getAttribute('#play','aria-label'),'Play')
   }
   assert.equal(await p.isVisible('#mirage'),false)
  }
  const go=hash=>p.evaluate(name=>location.hash=name,hash)
  const visit=name=>p.locator('#excursions').getByRole('button',{name,exact:true}).click()
  // Observe actual Web Audio starts. The Summit and Depths share one playhead.
  await p.addInitScript(()=>{
   window.starts=[]
   const start=AudioBufferSourceNode.prototype.start
   AudioBufferSourceNode.prototype.start=function(...args){
    start.apply(this,args)
    if(this.context instanceof AudioContext)window.starts.push(this)
   }
  })
  await p.goto(url+'/#BirthIsland')
  await check('Birth Island · Deoxys','Birth Island','No background music')
  assert.equal(await p.locator('#excursions button').count(),0)
  await p.fill('#volume','0')
  await go('FarawayIsland')
  await check('Faraway Island','Abandoned Ship')
  await visit('Forest · Mew')
  await check('Faraway Island · Forest · Mew','Abandoned Ship')
  assert.equal(await p.getAttribute('#play','aria-label'),'Pause')
  await p.waitForFunction(()=>window.starts.length&&document.querySelector('#sign').textContent==='Mew Forest')
  const islandStarts=await p.evaluate(()=>window.starts.length)
  // Hide custom fill to see the standalone forest, then return to the
  // same clearing on the regional map without starting another track.
  await p.evaluate(()=>document.querySelector('#fill').click())
  await check('Faraway Island · Forest · Mew','Abandoned Ship',null,true)
  await p.evaluate(()=>document.querySelector('#fill').click())
  await check('Faraway Island · Forest · Mew','Abandoned Ship')
  await visit('← Faraway Island')
  assert.equal(await p.evaluate(()=>window.starts.length),islandStarts,'Faraway Island restarted')
  await check('Faraway Island','Abandoned Ship')
  await go('SkyPillar')
  await check('Sky Pillar','Mt. Chimney')
  assert.equal(await p.locator('#excursions button').count(),0)
  const joins=await (await p.request.get(url+'/join')).json()
  async function checkLoop(key){
   const join=joins[key]
   assert(join?.period>0,'Missing loop for '+key)
   await p.waitForFunction(({start,period})=>{
    const s=window.starts.at(-1)
    return s?.loop&&s.loopStart===start/44100&&s.loopEnd===(start+period)/44100
   },join)
   assert.equal(await p.getAttribute('#play','aria-label'),'Pause')
   assert.equal(await p.textContent('#artist'),'Go Ichinose')
   // Render one second on each side of the wrap and compare both
   // channels with the crossfaded buffer played by the map.
   const count=await p.evaluate(async()=>{
    const {buffer,loop,loopStart,loopEnd}=window.starts.at(-1)
    const rate=buffer.sampleRate
    const ctx=new OfflineAudioContext(2,2*rate,rate)
    const node=Object.assign(ctx.createBufferSource(),{buffer,loop,loopStart,loopEnd})
    node.connect(ctx.destination)
    node.start(0,loopEnd-1)
    const audio=await ctx.startRendering()
    for(const c of [0,1]){
     const actual=audio.getChannelData(c),expected=buffer.getChannelData(c)
     for(let i=0;i<actual.length;i++){
      const index=Math.round((i<rate?loopEnd:loopStart)*rate)+i-rate
      if(actual[i]!==expected[index])throw Error('Loop mismatch at '+[c,i])
     }
    }
    return window.starts.length
   })
   return count
  }
  await p.selectOption('#place',{label:'Navel Rock'})
  await check('Navel Rock','Sevii Islands')
  await checkLoop('FRLG-1-61')
  await visit('Summit · Ho-Oh')
  await check('Navel Rock · Summit · Ho-Oh','Mt. Moon',null,true)
  const summit=await checkLoop('FRLG-1-30')
  await visit('Depths · Lugia')
  await check('Navel Rock · Depths · Lugia','Mt. Moon',null,true)
  assert.equal(await checkLoop('FRLG-1-30'),summit,'Mt. Moon restarted')
  await visit('← Navel Rock')
  await check('Navel Rock','Sevii Islands')
  await checkLoop('FRLG-1-61')
  await p.selectOption('#place',{label:'Faraway Island · Forest · Mew'})
  await check('Faraway Island · Forest · Mew','Abandoned Ship')
  await p.keyboard.press('Escape')
  assert.equal(await p.isDisabled('#lines'),false)
  assert.equal(await p.locator('#excursions button').count(),0)
  assert.deepEqual(errors,[])
  console.log('Island links, encounters, return controls and player states passed.')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
