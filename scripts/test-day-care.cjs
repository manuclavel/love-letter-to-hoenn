// Run against the local atlas. Check the fence, original gate and native
// movements as well as selection and playback with the fill toggled.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1250,height:890},reducedMotion:'reduce'})
  const url='http://127.0.0.1:8767/',errors=[]
  p.setDefaultTimeout(9000)
  p.on('pageerror',err=>errors.push(err.message))
  await p.route(url,async route=>{
   const res=await route.fetch()
   const hook=`window.dayTest={world,terrain,surface,yard,landscape,walker,
    state:()=>[areas[selected].file,trackKey,!!detail],
    at:(u,v)=>areas[hit(x+u*16*z,y+v*16*z)]?.file,
    point:(u,v)=>[x+u*16*z,y+v*16*z],
    sprites:()=>visible.filter(o=>nursery.contains((o.l+o.w/2-x)/z,(o.t+o.h-1-y)/z)).map(o=>o.title)
   }`
   await route.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const state=()=>p.evaluate(()=>dayTest.state())
  const sprites=()=>p.evaluate(()=>dayTest.sprites())
  await p.goto(url+'#DayCare')
  await p.waitForFunction(()=>window.dayTest&&dayTest.state()[0]==='DayCare')
  await settle()
  await p.fill('#volume','0')
  assert.deepEqual(await state(),['DayCare','1-34',false])
  const targets=await p.evaluate(()=>{
   const {world,terrain,surface,yard,landscape,walker,at}=dayTest
   // Composite the yard on the 16px grid and compare complete tiles
   // across both native route joins and the generated terrain.
   const canvas=document.createElement('canvas')
   canvas.width=32*16;canvas.height=25*16
   const c=canvas.getContext('2d',{willReadFrequently:true})
   const read=(x,y)=>new Uint32Array(c.getImageData(x*16,y*16,16,16).data.buffer)
   for(const time of [null,0,456,1040]){
    const image=a=>time!==null&&landscape(a,time)||a.img
    for(const a of [...terrain,...world.areas]){
     if(a.x>=202*16||a.y>=147*16||a.x+a.w<=170*16||a.y+a.h<=122*16)continue
     c.drawImage(image(surface.get(a)||a),a.x-170*16,a.y-122*16)
    }
    function check(x,y,u,v){
     c.drawImage(image(yard.route),u*16,v*16,16,16,0,0,16,16)
     const source=read(0,0)
     if(read(x-170,y-122).some((n,i)=>n!==source[i]))throw Error('Tile mismatch '+[time,x,y])
    }
    for(let x=172;x<196;x++)check(x,123,32,5)
    for(let y=124;y<145;y++)check(171,y,31,2)
    for(let y=124;y<138;y++)check(196,y,31,2)
    check(196,138,31,5)
    for(let x=197;x<200;x++)check(x,138,32,5)
    check(200,138,31,1);check(200,139,31,2)
    for(let y=139;y<=140;y++)for(let x=183;x<=186;x++)check(x,y,x-140,0)
    check(187,145,47,5);check(192,145,52,5)
    check(189,128,44,0);check(176,129,52,5);check(173,128,39,0)
    check(185,130,38,0);check(192,135,38,0);check(179,131,36,7)
   }
   for(const {motionSource,objects:[o]} of yard.actors){
    const original=motionSource.objects.find(p=>p.x===o.x&&p.y===o.y)
    if(original===o||original.sheet!==o.sheet)throw Error('Guest source '+o.title)
    const frames=new Set()
    for(let t=0;t<12000;t+=100){
     const f=walker(motionSource,o,t)
     if(!f||f.dx||f.dy)throw Error('Guest left its tile '+o.title)
     frames.add([f.frame,f.flip].join())
    }
    if(frames.size<2)throw Error('Frozen guest '+o.title)
   }
   return [[174,126],[192,145],[187,145],[187,146],[200.75,141],[200.25,137],[200.25,139]].map(([u,v])=>at(u,v+.5))
  })
  assert.deepEqual(targets,['DayCare','DayCare','DayCare','Route117','MauvilleCity','Route111','DayCare'])
  await p.selectOption('#objects','off')
  assert.deepEqual(await sprites(),[])
  await p.selectOption('#objects','ordinary')
  await p.click('#fill')
  assert.deepEqual(await state(),['Route117','1-34',false])
  assert.equal(await p.evaluate(()=>dayTest.at(174,126)),undefined)
  assert.equal(await p.evaluate(()=>dayTest.at(192,145)),'Route117')
  assert.equal(await p.locator('#place option:text-is("Pokémon Day Care")').count(),0)
  await p.click('#fill')
  const box=await p.locator('#scene').boundingBox()
  const [x,y]=await p.evaluate(()=>dayTest.point(176.5,129.5))
  await p.mouse.click(box.x+x,box.y+y)
  assert.deepEqual(await state(),['DayCare','1-34',false])
  await p.waitForFunction(()=>document.querySelector('#play').getAttribute('aria-label')==='Pause')
  await p.click('#play')
  for(const [width,height] of [[1250,890],[390,844],[740,360],[568,320]]){
   await p.setViewportSize({width,height})
   await settle()
   await p.selectOption('#place',{label:'Pokémon Day Care'})
   await settle()
   const occupants=await sprites()
   for(const name of ['Azurill','Poochyena','Pikachu','Azumarill','Kecleon'])assert(occupants.includes(name),name+' missing at '+width)
   assert.equal(occupants.filter(name=>name==='Zigzagoon').length,2)
  }
  assert.deepEqual(errors,[])
  console.log('Day Care fence, entrances, ponds, guests, music and four viewport sizes passed.')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
