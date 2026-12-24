const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage({viewport:{width:1280,height:800}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(15000)
 await p.addInitScript(()=>{
  window.played=[]
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(...args){
   window.played.push(this.buffer.length)
   return start.apply(this,args)
  }
 })
 await p.goto(process.argv[2]||'http://127.0.0.1:8767/',{waitUntil:'domcontentloaded'})
 await p.evaluate(()=>localStorage.setItem('hoenn.trainer.v1',JSON.stringify({stats:['MANUEL','11234','','123']})))
 await p.click('#menu-trigger')
 await p.click('#open-match')
 const d=p.locator('#pokenav')
 const click=name=>d.getByRole('button',{name,exact:true}).click()
 const text=d.locator('output span').first()
 await click('Call')
 await p.waitForTimeout(600)
 assert.equal(await text.textContent(),'·····')
 await click('Next')
 await p.waitForTimeout(200)
 const partial=await text.textContent()
 assert(partial.length>0&&partial.length<20,partial)
 await p.keyboard.press('a')
 assert.match(await text.textContent(),/MANUEL/)

 await p.keyboard.press('b')
 await p.emulateMedia({reducedMotion:'reduce'})
 await click('Call')
 await click('Next')
 assert.match(await text.textContent(),/Congratulations/)
 await p.keyboard.press('b')
 await click('Previous Contact groups')
 await click('Previous Contact groups')
 await click('Rose')
 await click('Profile')
 await click('Call')
 await click('Next')
 assert.match(await text.textContent(),/ROSE/)
 await p.keyboard.press('b')
 const played=await p.evaluate(()=>window.played)
 const cues=await p.evaluate(async()=>Object.values((await (await fetch('/interface/pokenav.json')).json()).calls.sounds).map(([,s])=>atob(s).length/2))
 assert(cues.every(n=>played.includes(n)),JSON.stringify(played))
 await click('Next Contact groups')
 await click('Next Contact groups')
 await p.evaluate(()=>document.getElementById('volume').value=0)
 const stats=await p.evaluate(async()=>{
  const data=await (await fetch('/interface/pokenav.json')).json()
  const byName=new Map([...data.leaders,...data.contacts].map(x=>[x.name,x]))
  const panel=document.querySelector('.pn-page')
  const call=panel.querySelector('[data-call]')
  const output=panel.querySelector('output')
  const rows=[...panel.querySelectorAll('.pn-leaders button')]
  let calls=0,pages=0
  for(const row of rows){
   row.click()
   const contact=byName.get(row.textContent)
   if(!contact?.callIds?.length)throw Error(row.textContent)
   for(let i=0;i<contact.callIds.length;i++){
    call.click()
    calls++
    for(let n=0;n<40&&!output.hidden;n++){
     const line=output.querySelector('span').textContent
     if(!line||/[{}]|undefined|\\[pnl]/.test(line))throw Error(contact.name+' '+line)
     pages++
     call.click()
    }
    if(!output.hidden)throw Error('Did not finish '+contact.name)
   }
  }
  return {calls,pages,contacts:rows.length}
 })
 assert.equal(stats.contacts,84)
 assert.equal(stats.calls,799)
 assert(stats.pages>3000)
 console.log(stats)
 assert.deepEqual(errors,[])
 console.log('Call timing, sounds, rotation, Trainer Card name and trainer profile passed')
 }finally{await b.close()}
})()
