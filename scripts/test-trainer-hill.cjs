const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1080,height:780}})
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  p.setDefaultTimeout(5500)
  const url='http://127.0.0.1:8767/'
  await p.route(url,async r=>{
   const res=await r.fetch()
   await r.fulfill({response:res,body:(await res.text()).replace('</script>','window.ht={hill,visible,get room(){return detail?.hill}}\n</script>')})
  })
  await p.goto(url+'#TrainerHill')
  const mode=p.locator('#excursions.hill select')
  await mode.waitFor()
  const step=async name=>{
   await p.locator('#passages [data-target="TrainerHill_'+name+'"]').first().click()
   await p.waitForFunction(n=>ht.room===n,name)
  }
  for(const [i,label] of ['Normal','Variety','Unique','Expert'].entries()){
   if(i===2)await p.setViewportSize({width:390,height:844})
   await mode.selectOption(label)
   assert.equal(await p.evaluate(()=>ht.hill.course),i)
   for(let f=1;f<=4;f++){
    await step(f+'F')
    assert.equal(await p.evaluate(()=>ht.hill.rooms[ht.room].objects.length),2)
    for(const slot of [0,1]){
     const key='Hill:'+label+':'+f+'F:'+slot
     const {x,y,name}=await p.evaluate(key=>{
      const actor=ht.visible.find(a=>a.object?.battleKey===key)
      if(!actor)throw Error('Missing '+key)
      const box=document.querySelector('#scene').getBoundingClientRect()
      return {x:box.x+actor.l+actor.w/2,y:box.y+actor.t+actor.h*.6,name:actor.title}
     },key)
     await p.mouse.click(x,y)
     await p.click('#team-preview .team-toggle',{timeout:2000})
     assert.equal(await p.locator('#speaker').textContent(),name)
     assert.equal(await p.locator('.team-slots button').count(),3)
     assert.equal(await p.locator('.team-slots ul').count(),3)
     assert.equal(await p.locator('#team-extra').textContent(),'No prize money')
     assert(await p.locator('#trainer-box').evaluate(d=>d.scrollWidth===d.clientWidth))
     await p.keyboard.press('Escape')
    }
   }
   await step('Roof')
   if(i%2){
    await step('Elevator')
    await p.getByRole('button',{name:'Reception',exact:true}).first().click()
    await p.waitForFunction(()=>ht.room==='Entrance'&&!ht.hill.ride)
   }else{
    for(let f=4;f>=1;f--)await step(f+'F')
    await step('Entrance')
   }
   console.log(label,'passed')
  }
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
