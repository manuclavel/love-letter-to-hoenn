const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:980,height:740}})
  p.setDefaultTimeout(5000)
  p.on('pageerror',err=>{console.error(err);process.exitCode=1})
  const url='http://127.0.0.1:8767/'
  await p.route(url,async r=>{
   const res=await r.fetch()
   const hook=`window.dialogueTest={
    get position(){return [x,y,z]},
    async show(file){
     const a=areas.find(a=>a.file===file)
     focusLocation(areas.indexOf(a),false,a.key,file==='GraniteCave_1F'?[36,9]:undefined)
     if(a.indoor&&!a.ready)await loadMap(a)
     render()
    },
    get actors(){return visible.filter(a=>a.person&&a.dialogue).map(a=>[a.title,a.l+a.w/2,a.t,a.h])}
   }`
   await r.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  await p.goto(url+'#Route101')
  await p.waitForFunction(()=>window.dialogueTest)
  const frame=()=>p.evaluate(()=>dialogueTest.position)
  const wait=ms=>p.waitForTimeout(ms)
  for(const [file,name] of [['Route101','Boy'],['GraniteCave_1F','Hiker'],['LittlerootTown_ProfessorBirchsLab','Scientist'],['RustboroCity_Gym','Youngster Josh']]){
   await p.evaluate(f=>dialogueTest.show(f),file)
   await wait(720)
   const scene=await p.locator('#scene').boundingBox()
   const before=await frame()
   const click=async()=>{
    const actor=await p.evaluate(n=>dialogueTest.actors.find(a=>a[0]===n),name)
    assert(actor,file)
    await p.mouse.click(scene.x+actor[1],scene.y+actor[2]+actor[3]*.6)
    await p.waitForSelector('#trainer-box:not([hidden])')
   }
   await click()
   const during=await frame()
   await wait(560)
   const check=async()=>{
    const box=await p.locator('#trainer-box').boundingBox()
    assert(Math.abs(scene.y+scene.height-box.y-box.height-14)<2,file)
    const actor=await p.evaluate(n=>dialogueTest.actors.find(a=>a[0]===n),name)
    assert(actor&&scene.y+actor[2]+actor[3]<=box.y,file+' obscured')
   }
   await check()
   const after=await frame()
   assert.equal(after[2],before[2])
   if(file==='RustboroCity_Gym'){
    assert(after[1]<during[1]&&during[1]<=before[1])
    await p.click('.team-toggle')
    await wait(560)
    await check()
   }
   await p.keyboard.press('Escape')
   await wait(550)
   assert.deepEqual(await frame(),before)
   console.log(file,'passed',Math.round(before[1]-after[1]),'px')
  }
  await p.evaluate(()=>dialogueTest.show('Route101'))
  await wait(720)
  const scene=await p.locator('#scene').boundingBox()
  const actor=await p.evaluate(()=>dialogueTest.actors.find(a=>a[0]==='Boy'))
  await p.mouse.click(scene.x+actor[1],scene.y+actor[2]+actor[3]*.6)
  await p.waitForSelector('#trainer-box:not([hidden])')
  await p.mouse.move(scene.x+140,scene.y+90)
  await p.mouse.down()
  await p.mouse.move(scene.x+215,scene.y+115,{steps:5})
  await p.mouse.up()
  assert(await p.isHidden('#trainer-box'))
  const manual=await frame()
  await wait(540)
  assert.deepEqual(await frame(),manual)
  console.log('Manual pan passed')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
