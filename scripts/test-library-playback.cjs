const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage()
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(7500)
  await p.addInitScript(()=>{
   // Exercise engines where only cancelScheduledValues is available.
   Object.defineProperty(AudioParam.prototype,'cancelAndHoldAtTime',{value:undefined})
   window.starts=[]
   const start=AudioBufferSourceNode.prototype.start
   AudioBufferSourceNode.prototype.start=function(...args){
    starts.push({offset:args[1],loop:this.loop})
    return start.apply(this,args)
   }
  })
  let release,requested
  const blocked=new Promise(r=>release=r)
  const fetching=new Promise(r=>requested=r)
  await p.route('**/*.flac',async r=>{requested();await blocked;await r.continue()},{times:1})
  await p.goto(process.env.LIBRARY_ORIGIN||'http://127.0.0.1:8765/')
  await p.waitForFunction(()=>document.querySelector('#play').onclick!==null)
  await p.fill('#volume','0')
  await p.click('#play')
  await fetching
  assert.equal(await p.getAttribute('#play','aria-label'),'Pause')
  await p.click('#play')
  release()
  assert.equal(await p.getAttribute('#play','aria-label'),'Play')
  await p.waitForLoadState('networkidle')
  assert.equal(await p.evaluate(()=>starts.length),0)
  await p.click('#play')
  await p.waitForFunction(()=>starts.length===1)
  await p.keyboard.press('r')
  await p.waitForFunction(()=>starts.length===2)
  await p.locator('nav button[aria-pressed=true]').focus()
  await p.keyboard.press('a')
  assert.equal(await p.getAttribute('#play','aria-label'),'Play')
  await p.keyboard.press('a')
  await p.waitForFunction(()=>starts.length===3)
  assert.deepEqual(errors,[])
  console.log('Library loading cancellation, track switch, keyboard pause and resume passed.')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
