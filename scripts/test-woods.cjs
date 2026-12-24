// Run with the local map server and Chrome. Trace paths on rendered pixels
// so a misplaced tree or a gap in the layer fails even if the click mask fits.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1250,height:890},reducedMotion:'reduce'})
  const url=(process.env.MAP_ORIGIN||'http://127.0.0.1:8767')+'/',errors=[]
  p.setDefaultTimeout(12000)
  p.on('pageerror',err=>errors.push(err.message))
  await p.route(url,async r=>{
   const res=await r.fetch()
   const hook=`window.probe={forest,visible,areas,world,
    at:(u,v)=>areas[hit(x+u*16*z,y+v*16*z)]?.file,
    point:(u,v)=>[x+u*16*z,y+v*16*z],
    state:()=>[areas[selected].file,trackKey,!!detail,playing],
    source:()=>current?.source
   }`
   await r.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  const ready=()=>p.waitForFunction(()=>window.probe&&probe.visible.some(o=>o.title==='Slakoth')&&probe.state()[0]==='PetalburgWoods')
  const state=()=>p.evaluate(()=>probe.state())
  const name='PetalburgWoods'
  await p.goto(url+'#'+name)
  await ready()
  assert.deepEqual(await state(),[name,'1-23',false,false])
  assert.equal(await p.inputValue('#place'),name)
  assert.equal(await p.textContent('#track'),'Petalburg Woods')
  const original=await p.evaluate(()=>{
   const {areas,forest,world,at}=probe
   const {woods,route,layer,actor}=forest
   if(woods.img.width!==768||woods.img.height!==704)throw Error('Regenerate the forest with animation_cache.py')
   const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
   ctx.canvas.width=layer.w;ctx.canvas.height=layer.h
   ctx.translate(-layer.x,-layer.y)
   ctx.drawImage(route.img,route.x,route.y)
   ctx.drawImage(layer.img,layer.x,layer.y)
   const read=(x,y,w,h)=>new Uint32Array(ctx.getImageData(x-layer.x,y-layer.y,w,h).data.buffer)
   // Compare the entire interior against the source, allowing only the
   // six warp tiles to change. Check all 16×16 pixels at each opening.
   const gates=[[10,210,62,183],[10,218,64,216],[32,222,84,216]]
   // Each Route 104 doorway spans three rows. Include the outer row
   // beyond the warp, where the old tree canopy cast a half-tile shadow.
   const grass=read(14*16,206*16,16,16)
   for(const [x,y] of gates)for(let j=y-1;j<=y+1;j++)for(let i=x;i<x+2;i++){
    if(!read(i*16,j*16,16,16).every((v,k)=>v===grass[k]))throw Error('Route 104 doorway texture at '+[i,j])
   }
   const core=()=>read(actor.x,actor.y+16,woods.w,38*16)
   const placed=core()
   ctx.drawImage(woods.img,actor.x,actor.y)
   for(const [,,x,y] of gates)ctx.drawImage(woods.img,14*16,8*16,32,16,x*16,y*16,32,16)
   if(!core().every((v,i)=>placed[i]===v))throw Error('Forest interior or entrance texture changed')
   ctx.drawImage(layer.img,layer.x,layer.y)
   // Match the opposite bank's crowns and the next pair of exposed trunks.
   const crowns=read(8*16,209*16,32,16),trunks=read(14*16,209*16,32,16)
   if(!read(12*16,209*16,32,16).every((v,i)=>v===crowns[i])||
      !read(12*16,210*16,32,16).every((v,i)=>v===trunks[i]))throw Error('Clipped pines at the north gate')
   const tile=(x,y)=>read(x*16+3,y*16+4,10,7).join(',')
   // Only accept plain or tall grass from the route and forest palettes.
   const floor=new Set([[14,206],[12,221],[62,186],[86,182]].map(([x,y])=>tile(x,y)))
   const steps=new Set(),key=(x,y)=>y*128+x
   for(let y=170;y<228;y++)for(let x=10;x<104;x++){
    if(x>=48&&y>=184&&y<216)continue
    if(floor.has(tile(x,y))&&at(x+.5,y+.5)===woods.file)steps.add(key(x,y))
   }
   // The two warps per gate must lead to the corresponding two warps at
   // the other end. Crossing a different trail would bypass the forest.
   for(const gate of gates){
    const [x,y]=gate,seen=new Set([key(x,y)])
    for(const k of seen)for(const d of [1,-1,128,-128])if(steps.has(k+d))seen.add(k+d)
    for(const other of gates)for(let i=0;i<2;i++){
     const [a,b,c,d]=other
     for(const k of [key(a+i,b),key(c+i,d)])if((seen.has(k)&&steps.has(k))!==(gate===other))throw Error('Disconnected or merged trail '+gate+' at '+[k%128,k>>7])
    }
   }
   for(const [x,y] of [[10,209],[10,219],[32,223],[27,195],[22,221],[5,198],[28,213]]){
    if(at(x+.5,y+.5)!==route.file)throw Error('Lost Route 104 at '+[x,y])
   }
   for(const a of world.areas){
    if(a===route)continue
    for(let y=Math.max(a.y,layer.y);y<Math.min(a.y+a.h,layer.y+layer.h);y+=16)
     for(let x=Math.max(a.x,layer.x);x<Math.min(a.x+a.w,layer.x+layer.w);x+=16)
      if(at(x/16+.5,y/16+.5)===woods.file)throw Error('Overlaps '+a.file)
   }
   return String(areas.indexOf(woods))
  })
  const mon=async title=>{
   await p.waitForFunction(t=>probe.visible.some(o=>o.title===t),title)
   const [x,y]=await p.evaluate(t=>{
    const o=probe.visible.find(o=>o.title===t)
    return [o.l+o.w/2,o.t+o.h/2]
   },title)
   const box=await p.locator('#scene').boundingBox()
   await p.mouse.click(box.x+x,box.y+y)
   await p.waitForSelector('#dex-name')
   assert.equal(await p.textContent('#dex-name'),title.toUpperCase())
   await p.click('#dex-tab-area')
   await p.click('.dex-place[href="#PetalburgWoods"]')
   await p.waitForSelector('.pokedex',{state:'hidden'})
   await ready()
   assert.equal(await p.inputValue('#place'),name)
  }
  await mon('Shroomish')
  await p.fill('#volume','0')
  await p.goto(url+'#Route104')
  await p.waitForFunction(()=>probe.at(10.5,210.5)==='PetalburgWoods'&&probe.state()[0]==='Route104')
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  const box=await p.locator('#scene').boundingBox()
  const [x,y]=await p.evaluate(()=>probe.point(10.5,210.5))
  await p.mouse.click(box.x+x,box.y+y)
  await p.waitForFunction(()=>probe.source())
  assert.deepEqual(await state(),[name,'1-23',false,true])
  await p.evaluate(()=>{window.song=probe.source();document.querySelector('#fill').click()})
  assert.deepEqual(await state(),[name,'1-23',true,true])
  assert.equal(await p.inputValue('#place'),original)
  await p.evaluate(()=>document.querySelector('#fill').click())
  assert.equal(await p.evaluate(()=>probe.source()===window.song),true)
  assert.deepEqual(await state(),[name,'1-23',false,true])
  await p.selectOption('#place',original)
  assert.equal((await state())[2],true)
  await p.selectOption('#place',name)
  assert.equal((await state())[2],false)
  await p.setViewportSize({width:390,height:844})
  await p.goto(url+'#'+name)
  await p.reload()
  await ready()
  await mon('Slakoth')
  assert.deepEqual(errors,[])
  console.log('Petalburg Woods passed: original interior, three distinct paths, music, fill, separate map and desktop/mobile Pokédex links')
 }finally{await b.close()}
})()
