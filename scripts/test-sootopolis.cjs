// Run against the local atlas with Playwright and Chrome.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1366,height:850},reducedMotion:'reduce'})
  const url='http://127.0.0.1:8767/?debug',errors=[]
  p.setDefaultTimeout(7500)
  p.on('pageerror',err=>errors.push(err.message))
  await p.route(url,async route=>{
   const res=await route.fetch()
   const hook=`window.testCity={
    zoomOut:()=>adjust(W/2,H/2,.5),
    state:()=>[areas[selected].file,trackKey,!!detail],
    at:(u,v)=>areas[hit(x+(560+u)*16*z,y+(140+v)*16*z)]?.file,
    point:(u,v)=>[x+(560+u)*16*z,y+(140+v)*16*z],
    areas,views,terrain,surface,actors,landscape,swimmers,city,visible
   }`
   await route.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  await p.goto(url+'#SootopolisCity')
  await p.waitForFunction(()=>window.testCity&&document.querySelector('#place').value==='city')
  await p.fill('#volume','0')
  const result=await p.evaluate(async()=>{
   const {areas,city,views,surface,swimmers,actors,landscape,at}=testCity
   const route=areas.find(a=>a.file==='Route126'),map=surface.get(route)
   const paths=(await (await fetch('/motion.json')).json()).Route126
   // Include the terrain chunks west and south of Route 126. Use a
   // shared origin so tile coordinates stay relative to the old route.
   const width=120*16,height=100*16
   const ctx=Object.assign(document.createElement('canvas'),{width,height}).getContext('2d',{willReadFrequently:true})
   function pixels(images,time=null){
    ctx.clearRect(0,0,width,height)
    for(const a of images){
     const x=a.x-route.x+640,y=a.y-route.y
     if(x>=width||y>=height||x+a.w<=0||y+a.h<=0)continue
     ctx.drawImage(time===null?a.img:landscape(a,time)||a.img,x,y)
    }
    return new Uint32Array(ctx.getImageData(0,0,width,height).data.buffer)
   }
   const original=pixels([{...city,x:route.x,y:route.y}])
   const surfaces=[...testCity.terrain,map]
   const still=pixels(surfaces)
   const water=[[7,0],[26,1],[26,2]]
   function sameTile(a,x,y,b,u,v){
    for(let i=0;i<16;i++)for(let j=0;j<16;j++)
     if(a[(16*y+i)*width+16*(40+x)+j]!==b[(16*v+i)*width+16*(40+u)+j])return false
    return true
   }
   const cx=-16,cy=24
   let moved=0,steps=0,changes=0
   const occupied=new Set()
   const positions=[]
   for(const a of swimmers){
    const o=a.objects[0]
    const x=(a.x-route.x)/16+o.x,y=(a.y-route.y)/16+o.y
    if(!route.objects.includes(o))throw Error('Unknown Route 126 object')
    if(o.kind!=='people'){
     if(x!==o.x||y!==o.y)throw Error('Moved the sandbar item')
     continue
    }
    if(x!==o.x||y!==o.y)moved++
    const offsets=Object.keys(paths[o.x+','+o.y]?.graph||{})
    for(const node of offsets.length?offsets:['0,0']){
     const [dx,dy]=node.split(',').map(Number),u=x+dx,v=y+dy
     const key=v*120+u
     if(occupied.has(key)||at(u+.5,v+.5)!=='Route126')throw Error('Blocked patrol '+[u,v])
     occupied.add(key)
     positions.push([u,v])
     steps++
    }
   }
   const locals=actors.find(a=>a.file===city.file)
   if(!locals||locals.x!==route.x+16*cx||locals.y!==route.y+16*cy)throw Error('City actor offset')
   for(const o of locals.objects)if(at(cx+.5+o.x,cy+.5+o.y)!==city.file)throw Error('City actor outside crater')
   for(const time of [null,0,456,1040]){
    const image=pixels(surfaces,time)
    const sea=pixels([route],time)
    for(const [x,y] of positions)
     if(!water.some(([u,v])=>sameTile(image,x,y,sea,u,v)))throw Error('Patrol off water '+[x,y,time])
    for(let y=0;y<60;y++)for(let x=0;x<60;x++){
     if(!sameTile(image,x+cx,y+cy,original,x,y))throw Error('City pixel mismatch '+[x,y,time])
     if(at(cx+x+.5,cy+y+.5)!==city.file)throw Error('City hit mismatch '+[x,y])
    }
    // Preserve the full approaches to Routes 124 and 127.
    for(let y=0;y<80;y++)for(let x=0;x<80;x++){
     if((y<18||x>=62)&&!sameTile(image,x,y,sea,x,y))throw Error('Route boundary changed '+[x,y,time])
    }
    if(time!==null)for(let i=0;i<image.length;i++)if(image[i]!==still[i])changes++
   }
   // Route 126 now includes wild Pokémon as well as the item and swimmers.
   const trainers=swimmers.filter(a=>a.objects[0].kind==='people')
   return {swimmers:trainers.length,moved,steps,changes,actors:locals.objects.length}
  })
  console.log(result)
  assert.equal(result.swimmers,8)
  assert.equal(result.moved,4)
  assert.equal(result.steps,56)
  assert(result.changes>0)
  const state=()=>p.evaluate(()=>testCity.state())
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const clickAt=async(u,v,expected)=>{
   await settle()
   const [x,y]=await p.evaluate(([u,v])=>testCity.point(u,v),[u,v])
   const box=await p.locator('#scene').boundingBox()
   await p.mouse.click(box.x+x,box.y+y)
   assert.deepEqual(await state(),expected)
   await p.waitForFunction(()=>document.querySelector('#play').getAttribute('aria-label')==='Pause')
   await p.click('#play')
  }
  await clickAt(-7,55,['SootopolisCity','2-27',false])
  // This deep-water tile opens the underwater map.
  await clickAt(53,42,['Underwater_Route126','2-26',true])
  await p.selectOption('#place','city')
  await settle()
  assert.deepEqual(await state(),['SootopolisCity','2-27',false])
  await p.click('#fill')
  assert.equal(await p.evaluate(()=>testCity.at(14,54)),'Route126')
  await p.click('#fill')
  assert.equal(await p.evaluate(()=>testCity.at(14,54)),'SootopolisCity')
  const i=await p.evaluate(()=>testCity.areas.indexOf(testCity.city))
  await p.selectOption('#place',String(i))
  assert.deepEqual(await state(),['SootopolisCity','2-27',true])
  await p.evaluate(()=>testCity.zoomOut())
  assert.deepEqual(await state(),['SootopolisCity','2-27',false])
  await p.selectOption('#place',String(i))
  await p.setViewportSize({width:390,height:844})
  await settle()
  await p.evaluate(()=>location.hash='Sootopolis')
  await p.waitForFunction(()=>document.querySelector('#place').value==='city')
  await settle()
  const corners=await p.evaluate(()=>[testCity.point(-23,20),testCity.point(50,89)])
  const scene=await p.locator('#scene').boundingBox()
  for(const [x,y] of corners)assert(x>=12&&y>=12&&x<scene.width-12&&y<scene.height-12)
  assert.deepEqual(errors,[])
  console.log('City, coastline, swimmers, tracks, raw map, and phone framing passed.')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
