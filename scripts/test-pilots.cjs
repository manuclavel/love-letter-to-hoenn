// Run against the local atlas with Playwright and Chrome.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const origin=process.env.MAP_ORIGIN||'http://127.0.0.1:8767'
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'})
  const errors=[]
  p.setDefaultTimeout(12000)
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
  await p.route(origin+'/?debug',async route=>{
   const res=await route.fetch()
   const hook=`window.compare={
    pilots,terrain,forest,world,frameMs,landscape,walker,visible,
    point:(u,v)=>[x+16*u*z,y+16*v*z,z],
    camera:()=>[(W/2-x)/(16*z),(H/2-y)/(16*z),z,selected,trackKey,playing],
    capture:()=>canvas.toDataURL()
   }`
   await route.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  await p.goto(origin+'/?debug#ForestPilot')
  await p.waitForFunction(()=>window.compare)
  const audit=await p.evaluate(()=>{
   const {terrain,pilots,world,frameMs,landscape}=compare
   const old=terrain[0],next=pilots.layer
   for(const k of ['x','y','w','h'])if(old[k]!==next[k])throw Error('Pilot dimensions '+k)
   const read=a=>a.img.getContext('2d').getImageData(0,0,a.w,a.h).data
   const before=read(old),after=read(next)
   let changed=0
   for(let i=0;i<before.length;i+=4){
    if(before[i+3]!==after[i+3])throw Error('Painted outside generated fill at pixel '+i/4)
    if(before[i]!==after[i]||before[i+1]!==after[i+1]||before[i+2]!==after[i+2])changed++
   }
   // The playable Woods interior does not move when widening a trail.
   const interior=a=>a.img.getContext('2d').getImageData(48*16-a.x,178*16-a.y,48*16,40*16).data
   const woods=interior(compare.forest.layer)
   if(!interior(pilots.woods).every((c,j)=>c===woods[j]))throw Error('Changed native Petalburg Woods')
   const patches=new Set()
   for(const xy of Object.values(next.patches))for(let i=0;i<xy.length;i+=2){
    const u=xy[i],v=xy[i+1],k=v*next.w+u
    if(u%8||v%8||u<0||v<0||u+8>next.w||v+8>next.h||patches.has(k)||!after[4*k+3])
     throw Error('Invalid pilot quadrant '+[u,v])
    patches.add(k)
   }
   // Compare original metatiles with the composed southwest, paused and
   // across all eight phases. A moving sea underneath a static tree fails.
   const g=Object.assign(document.createElement('canvas'),{width:16,height:16}).getContext('2d',{willReadFrequently:true})
   function tile(a,u,v,t){
    const img=t===null?a.img:landscape(a,t)||a.img
    g.clearRect(0,0,16,16)
    g.drawImage(img,u,v,16,16,0,0,16,16)
    return g.getImageData(0,0,16,16).data
   }
   for(const [file,x,y,u,v,moving] of [
    ['PetalburgCity',23,3,102,267,false],['LittlerootTown',0,8,105,263,true],
    ['Route105',13,48,75,313,false],['Route124',56,37,96,320,true]
   ]){
    const src=world.areas.find(a=>a.file===file)
    const frames=new Set()
    for(let i=-1;i<8;i++){
     const t=i<0?null:(i+.5)*frameMs
     const ref=tile(src,x*16,y*16,t),pixels=tile(next,u*16-next.x,v*16-next.y,t)
     if(!ref.every((c,j)=>c===pixels[j]))throw Error('Wrong donor '+[file,u,v,i])
     if(i>=0)frames.add(pixels.join())
    }
    if((frames.size>1)!==moving)throw Error('Unexpected animation '+file)
   }
   // Each reachable cell belongs to this fill only. Walkers cannot share
   // it with another guest, leave their small habitat, or step onto a reef.
   const occupied=new Set()
   const sea=world.areas.find(a=>a.file==='Route109')
   const plainWater=tile(sea,32,0,null)
   const pond=tile(world.areas.find(a=>a.file==='PetalburgCity'),23*16,3*16,null)
   for(const o of pilots.actors.objects){
    const graph=o.path.graph
    for(const delta of Object.keys(graph)){
     const [dx,dy]=delta.split(',').map(Number)
     const u=o.x+dx,v=o.y+dy,key=u+','+v
     if(occupied.has(key))throw Error('Shared pilot path '+key)
     occupied.add(key)
     const layer=pilots.ground(o,u*16,v*16)
     const ground=tile(layer,u*16-layer.x,v*16-layer.y,null)
     if(!ground[3])throw Error('Outside pilot fill '+key)
     const water=['Lotad','Marill','Corphish','Goldeen'].includes(o.title)?pond:
      (o.region==='ocean'&&!['Pelipper','Wingull'].includes(o.title)||
       o.region==='southwest'&&['Tentacool','Wailmer','Pelipper'].includes(o.title))?plainWater:null
     if(water&&!water.every((c,j)=>c===ground[j]))throw Error('Blocked water path '+o.title+' '+key)
    }
    const actor={...o},frames=new Set()
    for(let i=0;i<512;i+=4){
     const pose=compare.walker(pilots.actors,actor,i*frameMs/16)
     if(!pose||pose.frame*o.w>=o.sheet.width)throw Error('Missing frame '+o.title)
     if(!graph[Math.round(pose.dx/16)+','+Math.round(pose.dy/16)])throw Error('Exited habitat '+o.title)
     frames.add(pose.frame)
    }
    if(frames.size<2)throw Error('Frozen pilot wildlife '+o.title)
   }
   return {changed,patches:patches.size,guests:pilots.actors.objects.length,reachable:occupied.size}
  })
  assert(audit.changed>0)
  assert.equal(await p.locator('#pilots').count(),0)
  const pilot=p.locator('#fill')
  const camera=()=>p.evaluate(()=>compare.camera())
  const capture=()=>p.evaluate(()=>compare.capture())
  const toggle=async expected=>{
   if(!await pilot.isVisible())await p.click('#settings')
   await pilot.click()
   assert.equal(await pilot.getAttribute('aria-pressed'),String(expected))
  }
  for(const [hash,key,title] of [['ForestPilot','forest','Marill'],['SeaPilot','sea','Wailmer']]){
   if(key==='sea')await p.evaluate(hash=>location.hash=hash,hash)
   await p.waitForFunction(key=>{
    const [x,y]=compare.camera(),a=compare.pilots[key]
    return Math.hypot(x-a.x,y-a.y)<.1
   },key)
   assert.equal(await pilot.getAttribute('aria-pressed'),'true')
   const state=await camera(),after=await capture()
   const guest=()=>p.evaluate(title=>{
    const o=compare.visible.find(o=>o.pokemon&&o.title===title)
    return o&&[o.l+o.w/2,o.t+o.h/2]
   },title)
   const point=await guest()
   assert(point,'Missing '+title)
   await toggle(false)
   assert.deepEqual(await camera(),state)
   assert.equal(await guest(),undefined)
   const before=await capture()
   assert(before!==after,'No visible difference '+key)
   await toggle(true)
   assert.deepEqual(await camera(),state)
   assert(await capture()===after,'Comparison changed the restored image '+key)
   await toggle(false)
   assert(await capture()===before,'Comparison changed the original image '+key)
   await toggle(true)
   const box=await p.locator('#scene').boundingBox()
   await p.mouse.click(box.x+point[0],box.y+point[1])
   await p.waitForSelector('#dex-name')
   assert.equal(await p.textContent('#dex-name'),title.toUpperCase())
   await p.keyboard.press('Escape')
   await p.waitForSelector('.pokedex',{state:'hidden'})
   await p.waitForURL('**/*#'+hash)
   await p.emulateMedia({reducedMotion:'no-preference'})
   await p.waitForSelector('body:not(.still)')
   await p.keyboard.press('h')
   assert.equal(await pilot.getAttribute('aria-pressed'),'false')
   assert.equal(await guest(),undefined)
   await p.keyboard.press('h')
   assert.equal(await pilot.getAttribute('aria-pressed'),'true')
   assert(await guest())
   assert.equal(await p.locator('body.still').count(),0)
   await p.emulateMedia({reducedMotion:'reduce'})
   await p.waitForSelector('body.still')
   assert(await capture()===after,'Wrong paused image after live toggle '+key)
  }
  await p.evaluate(()=>location.hash='PetalburgWoods')
  await p.waitForFunction(()=>compare.camera()[1]<230&&compare.camera()[2]>.42)
  const woodsFrame=await capture()
  const trail=()=>p.evaluate(()=>{
   const {point,visible}=compare
   return [['Silcoon',54,174],['Shroomish',44,202],['Slakoth',57,220]].filter(([title,u,v])=>{
    const [cx,foot]=point(u+.5,v+1)
    return visible.some(o=>o.title===title&&Math.abs(o.l+o.w/2-cx)<2&&Math.abs(o.t+o.h-foot)<2)
   }).length
  })
  assert.equal(await trail(),3)
  await toggle(false)
  assert.equal(await trail(),0)
  await toggle(true)
  // Returning from the standalone woods schedules the regional camera on the next frame.
  await p.waitForFunction(()=>compare.camera()[1]<230&&compare.camera()[2]>.42)
  assert(await capture()===woodsFrame,'Woods comparison changed the restored image')
  await p.click('#fit')
  await p.click('#fill')
  assert(await pilot.isEnabled())
  assert.equal(await p.getAttribute('#fill','aria-pressed'),'false')
  await p.click('#fill')
  assert.equal(await pilot.getAttribute('aria-pressed'),'true')
  for(const [width,height] of [[1321,768],[1181,768],[1111,768],[390,844],[740,360]]){
   await p.setViewportSize({width,height})
   await toggle(false)
   if(!await pilot.isVisible())await p.click('#settings')
   const box=await pilot.boundingBox()
   assert(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=height,'Clipped toggle at '+width)
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width)
   await toggle(true)
  }
  assert.deepEqual(errors,[])
  console.log('Both pilots, native phases, wildlife, reversible camera and mobile controls passed.',audit)
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
