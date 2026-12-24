const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:980,height:720},reducedMotion:'no-preference'})
  const url='http://127.0.0.1:8767/?debug'
  const errors=[]
  p.setDefaultTimeout(12000)
  p.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  await p.route(url,async route=>{
   const res=await route.fetch()
   const hook=`window.lake={
    sample:f=>{
     clock=lakeStart+(f+.1)*frameMs/16
     draw()
     return visible.filter(v=>v.pokemon).map(v=>[v.title,v.l,v.t,v.frame])
    },
    camera:()=>[x,y,z],
    center:()=>[(W/2-x)/z,(H/2-y)/z,z],
    width:()=>W,
    pan:factor=>adjust(W/2,H/2,factor,15,12),
    audio:()=>current?.key,
    finish:()=>current.source.stop(),
    raw:()=>areas.indexOf(city)
   }`
   await route.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  await p.goto(url+'#SootopolisCity')
  await p.waitForFunction(()=>window.lake)
  await p.fill('#volume','0')
  await p.click('#lake-event')
  await p.waitForTimeout(900)
  if(process.env.SNAPSHOT)await p.waitForTimeout(1400)
  if(process.env.SNAPSHOT)await p.screenshot({path:'/private/tmp/lake.png'})
  const samples=await p.evaluate(()=>[0,80,150,200,260,330,400].map(lake.sample))
  const shake=await p.evaluate(()=>{
   const before=lake.camera()
   const positions=[151,152,157,192,328,331,352,357,392].map(f=>lake.sample(f).find(v=>v[0]==='Groudon').slice(1,3))
   return {before,after:lake.camera(),positions}
  })
  assert.deepEqual(shake.before,shake.after)
  const [base,a,bounce,end,c,d,e,g,rest]=shake.positions
  assert.equal(base[1],end[1])
  const scale=shake.before[2]
  for(const [first,last,width] of [[a,bounce,1],[c,d,1],[e,g,2]]){
   assert(Math.abs(last[0]-first[0]-2*width*scale)<1)
   assert(Math.abs(last[1]-first[1]-2*scale)<1)
  }
  assert.equal(rest[1],base[1])
  for(const name of ['Kyogre','Groudon','Rayquaza']){
   const frames=samples.flat().filter(o=>o[0]===name)
   assert(new Set(frames.map(o=>o[3])).size>1,name+' frames')
   assert(new Set(frames.map(o=>o[name==='Rayquaza'?2:1])).size>1,name+' motion')
  }
  assert.equal(samples[3].length,3)
  await p.evaluate(()=>lake.pan(.85))
  assert.equal(await p.evaluate(()=>lake.sample(300).length),3)
  const center=await p.evaluate(()=>lake.center())
  for(const width of [390,980]){
   await p.setViewportSize({width,height:720})
   await p.waitForFunction(w=>lake.width()===w,width)
   const after=await p.evaluate(()=>lake.center())
   assert(after.every((value,i)=>Math.abs(value-center[i])<.01),'lost camera on resize: '+after)
   assert.equal(await p.getAttribute('#lake-event','aria-pressed'),'true')
  }
  await p.evaluate(()=>lake.pan(.1))
  assert.equal(await p.evaluate(()=>lake.sample(401).length),3)
  if(await p.locator('#verb').textContent()==='Play')await p.click('#play')
  await p.waitForFunction(()=>lake.audio()==='3-03')
  await p.evaluate(()=>lake.finish())
  await p.waitForFunction(()=>lake.audio()==='3-02')
  await p.click('#lake-event')
  await p.waitForFunction(()=>lake.audio()==='2-27')
  await p.selectOption('#place',String(await p.evaluate(()=>lake.raw())))
  await p.click('#lake-event')
  await p.waitForTimeout(900)
  assert.equal(await p.evaluate(()=>lake.sample(210).length),3)
  await p.click('#lake-event')
  assert.deepEqual(errors,[])
  console.log('Both lake views, movement, camera and soundtrack transitions passed.')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
