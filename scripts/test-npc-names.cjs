// Run with scripts/map_server.py and the current scripts/objects.py cache.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1540,height:1030},reducedMotion:'reduce',hasTouch:true})
  const url='http://127.0.0.1:8767/',errors=[]
  p.setDefaultTimeout(7500)
  p.on('pageerror',e=>errors.push(e.message))
  await p.route(url,async route=>{
   const res=await route.fetch()
   const hook='window.npcTest={objects,sourceMaps,visible,file:()=>areas[selected].file,state:()=>[selected,x,y,z,trackKey,playing,request],started:()=>playing&&current?.key===trackKey}'
   await route.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  await p.goto(url+'#Route104')
  await p.waitForFunction(()=>window.npcTest&&npcTest.file()==='Route104')
  await p.evaluate(()=>{
   for(const a of npcTest.sourceMaps){
    const tiles=new Set()
    for(const o of a.objects){
     const key=o.x+','+o.y
     if(tiles.has(key))throw Error('Shared tile '+a.file+' '+key+' '+o.title)
     tiles.add(key)
    }
   }
   const count=(file,name)=>npcTest.sourceMaps.find(a=>a.file===file).objects.filter(o=>o.title===name).length
   for(const pair of [['Route101','Professor Birch'],['Route101','Boy'],['LittlerootTown','Truck'],['MtChimney-Peak','Lava Cookie Lady']]){
    if(count(...pair)!==1)throw Error('Unexpected cast '+pair)
   }
  })
  const rows=await p.evaluate(()=>Object.values(npcTest.objects).flat().filter(o=>o.kind==='people'))
  assert.ok(rows.length>=1253,'Missing exported people')
  const trainers=rows.filter(o=>o.intro)
  assert.equal(trainers.length,471)
  const directory=await p.evaluate(()=>fetch('/interface/pokenav.json').then(res=>res.json()))
  for(const actor of trainers){
   const battle=directory.guests[actor.battleKey]
   assert(battle?.team.length,actor.title+' '+actor.battleKey)
   for(const party of [battle.team,...Object.values(battle.variants??{})]){
    for(const member of party)assert(directory.party.icons[member.split(' Lv.')[0]],member)
   }
  }
  assert.deepEqual(directory.guests['MauvilleCity:8:6'].team,['Ralts Lv.16'])
  assert.deepEqual(directory.guests['Route103:10:3'].variants.Mudkip,['Treecko Lv.5'])
  assert.equal(rows.filter(o=>o.dialogue).length,736)
  assert.equal(rows.filter(o=>!o.dialogue&&!o.intro).length,108)
  for(const o of rows.filter(o=>o.intro||o.dialogue)){
   assert(!(o.intro&&o.dialogue))
   const screens=o.intro??o.dialogue
   assert(screens.length>0)
   for(const text of screens)assert(text&&text.split('\n').length<=2&&!/[{}\\$]/.test(text),o.title)
  }
  const lines=async file=>p.evaluate(file=>npcTest.objects[file].filter(o=>o.dialogue).map(o=>o.dialogue.join('\n')),file)
  const grunts=await lines('Route112')
  assert(grunts.some(s=>s.startsWith('Hey, man, is our leader')))
  assert(grunts.some(s=>s.startsWith('Sounds like it, yeah.')))
  assert((await lines('SafariZone')).some(s=>s.includes('POKéBLOCK FEEDER')))
  assert((await lines('DewfordTown')).some(s=>s.includes('GOOD MUSIC')))
  // Independently verify the script-to-person mapping, including shared graphics.
  const at=async(file,x,y)=>p.evaluate(([file,x,y])=>
   npcTest.objects[file].find(o=>o.x===x&&o.y===y&&o.kind==='people')?.title,[file,x,y])
  assert.equal(await at('Route104',11,44),'Lady Cindy')
  assert.equal(await at('Route104',30,50),'Woman')
  assert.equal(await at('Route104',27,15),'Twin Gina')
  assert.equal(await at('Route104',28,15),'Twin Mia')
  assert.equal(await at('Route111',13,114),'Winstrate Victor')
  assert.deepEqual(rows.filter(o=>!o.title||/[0-9_·]|\b[MF]$|\bVar\b/.test(o.title)),[])
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  let tested=0
  async function check(file,labels){
   if(!await p.evaluate(f=>npcTest.file()===f,file))await p.evaluate(file=>location.hash=file==='MtChimney-Peak'?'MtChimney':file,file)
   await p.waitForFunction(file=>npcTest.file()===file,file)
   await settle()
   const box=await p.locator('#scene').boundingBox()
   for(const name of labels){
    const who=await p.evaluate(name=>{
     const sprite=npcTest.visible.find(o=>o.title===name&&o.l>=0&&o.t>=0)
     if(sprite){const {l,t,w,h}=sprite;return {l,t,w,h}}
    },name)
    assert(who,'Missing '+name+' on '+file)
    const {l,t,w,h}=who
    // Fredrick's lower half is hidden by the foreground on Route 123.
    await p.mouse.move(box.x+l+w*.5,box.y+t+h*(name==='Expert Fredrick' ? .5 : .64))
    const text=await p.textContent('#tooltip')
    assert(text===name,file+' expected '+name+' got '+text)
    const bounds=await p.locator('#tooltip').boundingBox()
    assert(bounds.x>=box.x&&bounds.x+bounds.width<=box.x+box.width+1)
    tested++
   }
  }
  const state=()=>p.evaluate(()=>npcTest.state())
  async function talk(file,name,first){
   await check(file,[name])
   const before=await state()
   await p.mouse.down();await p.mouse.up()
   await p.waitForSelector('#trainer-box:not([hidden]), #pokenav[open] .pn-leaders')
   if(await p.isVisible('#pokenav')){
    const selected=await p.locator('#pokenav .pn-leaders [aria-pressed=true]').innerText()
    assert(selected.includes(name.split(' ').pop()),name+' opened '+selected)
    const intro=await p.evaluate(([file,name])=>npcTest.objects[file].find(o=>o.title===name).intro,[file,name])
    assert.equal(intro[0],first)
    await p.keyboard.press('Escape')
    await p.waitForSelector('#pokenav',{state:'hidden'})
    assert.deepEqual(await state(),before)
    return before
   }
   assert(await p.isVisible('#trainer-box'),name)
   assert.equal(await p.textContent('#speaker'),name)
   assert.equal(await p.textContent('#speech-text'),first)
   assert.deepEqual(await state(),before)
   return before
  }
  await p.fill('#volume','0')
  await p.click('#play')
  await p.waitForFunction(()=>npcTest.started())
  const music=await talk('Route104','Lady Cindy','We must have been fated to meet.\nMay I ask you for a battle?')
  await p.waitForSelector('#team-preview .team-slots button')
  assert.equal(await p.locator('.team-slots button').first().getAttribute('aria-label'),'Zigzagoon, level 7 · Open Pokédex')
  await p.click('.team-toggle')
  assert.match(await p.innerText('#team-extra'),/1,400/)
  assert.match(await p.innerText('.team-slots p'),/NUGGET/)
  assert.deepEqual(await p.locator('.team-slots li').allTextContents(),['TACKLE','GROWL','TAIL WHIP'])
  await p.selectOption('#team-extra select',{index:4})
  assert.match(await p.innerText('#team-extra'),/7,200/)
  assert.match(await p.innerText('.team-slots'),/LINOONE/)
  await p.click('.team-toggle')
  assert.match(await p.innerText('.team-slots'),/ZIGZAGOON/)
  if(await p.isVisible('#trainer-box'))await p.click('#speech')
  assert(await p.isHidden('#trainer-box'))
  assert.deepEqual(await state(),music)
  await talk('Route104','Twin Gina',"GINA: Okay, let's battle with our\nPOKéMON!")
  if(await p.isVisible('#trainer-box'))await p.keyboard.press('b')
  assert(await p.isHidden('#trainer-box'))
  await talk('Route104','Twin Mia','MIA: We are twins, so we battle\nPOKéMON together.')
  if(await p.isVisible('#trainer-box'))await p.click('#end-talk')
  assert.deepEqual(await state(),music)
  await talk('Route104','Woman',"You're a thief if you try to steal\nsomeone else's POKéMON.")
  await p.click('#speech')
  assert.equal(await p.textContent('#speech-text'),'You should throw POKé BALLS only at\nwild POKéMON.')
  await p.click('#speech')
  assert.deepEqual(await state(),music)
  await p.click('#play')
  const view=await talk('Route102','Youngster Calvin',"If you have POKéMON with you, then\nyou're an official POKéMON TRAINER!")
  if(await p.isVisible('#trainer-box')){
  await p.keyboard.press('a')
  assert.equal(await p.textContent('#speech-text'),"you're an official POKéMON TRAINER!\nYou can't say no to my challenge!")
  await p.keyboard.press('Enter')
  assert(await p.isHidden('#trainer-box'))
  }
  assert.deepEqual(await state(),view)
  await talk('MtChimney-Peak','Magma Leader Maxie','MAXIE: Hm?\nWho are you?')
  if(await p.isVisible('#trainer-box')){
   await p.click('#speech')
   assert.equal(await p.textContent('#speech-text'),'… … … … … …\n… … … … … …')
   await p.keyboard.press('Escape')
  }
  assert(await p.isHidden('#trainer-box'))
  await check('Route104',['Lady Cindy','Rich Boy Winston','Twin Gina','Twin Mia','Woman'])
  await check('Route104',['Mr. Briney'])
  const silent=await state()
  await p.mouse.down();await p.mouse.up()
  assert(await p.isHidden('#trainer-box'),'Silent boarding scene must not open a conversation')
  assert.deepEqual(await state(),silent)
  await talk('Route117','Day Care Man',"I'm the DAY-CARE MAN.")
  await p.keyboard.press('Escape')
  await talk('SootopolisCity','Kiri',"Hi, what's your name?")
  await p.keyboard.press('Escape')
  await check('Route104',['Mr. Briney','May'])
  await check('Route101',['Boy'])
  await check('Route102',['Youngster Calvin','Bug Catcher Rick'])
  await check('Route117',['Day Care Man','Anna (Sr. and Jr.)','Meg (Sr. and Jr.)','Pokémon Breeder Isaac'])
  await check('LavaridgeTown',['Hot Spring Bather','Egg Lady'])
  await check('MossdeepCity',["King's Rock Boy",'DynamicPunch Tutor'])
  await check('SlateportCity',['Captain Stern','Cameraman Ty','Reporter Gabby','Energy Guru'])
  await check('SootopolisCity',['Kiri','Aqua Leader Archie'])
  await check('MtChimney-Peak',['Magma Admin Tabitha','Magma Leader Maxie','Team Aqua Grunt','Beauty Melissa'])
  await check('Route101',['Professor Birch','Zigzagoon'])
  await check('MauvilleCity',['Wally'])
  await check('Route120',['Steven','Kecleon'])
  assert.deepEqual(rows.filter(o=>o.title==='Lava Cookie Lady').map(o=>[o.x,o.y]),[[19,39]])
  await check('Route123',['Expert Fredrick'])
  await check('Route104',['Youngster Billy'])
  // Enable motion through the device preference, without moving the mouse from Billy's initial tile.
  await p.emulateMedia({reducedMotion:'no-preference'})
  await p.waitForSelector('body:not(.still)')
  await p.waitForFunction(()=>!document.body.classList.contains('still')&&
   document.querySelector('#tooltip').textContent==='')
  await settle()
  await check('Route104',['Lady Cindy','Rich Boy Winston'])
  await p.mouse.move(0,0)
  assert.equal(await p.textContent('#tooltip'),'')
  // In landscape the boy's first page opens directly under the original tap.
  await p.emulateMedia({reducedMotion:'reduce'})
  await p.setViewportSize({width:740,height:360})
  await p.goto(url+'#Route101')
  await p.reload()
  await p.waitForFunction(()=>window.npcTest&&npcTest.file()==='Route101')
  await check('Route101',['Boy'])
  const point=await p.evaluate(()=>{
   const o=npcTest.visible.find(o=>o.dialogue?.[0].startsWith('Wild POKéMON'))
   const box=document.querySelector('#scene').getBoundingClientRect()
   return [box.x+o.l+o.w/2,box.y+o.t+o.h*.64]
  })
  await p.touchscreen.tap(...point)
  await settle()
  assert.equal(await p.textContent('#speech-text'),'Wild POKéMON will jump out at you in\ntall grass.')
  await p.tap('#speech')
  assert.match(await p.textContent('#speech-text'),/^If you want to catch/)
  await p.tap('#speech')
  assert(await p.isHidden('#trainer-box'))
  assert.deepEqual(errors,[])
  console.log(tested,'hover checks passed')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
