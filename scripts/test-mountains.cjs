// Run against the local atlas. Check the regional mountains and their
// full, separate source maps, including the actual click and music path.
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
   const hook=`window.testMap={
    state:()=>[areas[selected].file,trackKey,!!detail],
    at:(u,v)=>areas[hit(x+u*16*z,y+v*16*z)]?.file,
    point:(u,v)=>[x+u*16*z,y+v*16*z],
    areas,views,surface,actors,landscape,terrain
   }`
   await route.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  await p.goto(url+'#MtPyre')
  await p.waitForFunction(()=>window.testMap&&document.querySelector('#place').value.startsWith('mountain:'))
  await p.fill('#volume','0')
  const locations=await p.evaluate(()=>{
   const {at,views,actors,areas,surface,landscape,terrain}=window.testMap
   // The north lip closes both lava channels before the ash forest.
   // Check its three bands, the unscaled device and the lower terrace.
   const peak=areas.find(a=>a.file==='MtChimney-Peak')
   const section=terrain.find(a=>a.x<=110*16&&a.x+a.w>110*16&&a.y<=30*16&&a.y+a.h>30*16)
   const probe=Object.assign(document.createElement('canvas'),{width:16,height:16}).getContext('2d',{willReadFrequently:true})
   function pixels(img,x,y){
    probe.drawImage(img,x*16,y*16,16,16,0,0,16,16)
    return probe.getImageData(0,0,16,16).data
   }
   for(const [x,y,u,v] of [[110,24,8,11.5],[110,25,19,1.5],[108,26,15,1.5],[113,26,18,1.5],
      [105,30,14,5],[105,31,14,6],[110,35,19,10],[110,44,19,22]]){
    const src=pixels(peak.img,u,v)
    const actual=pixels(section.img,x-section.x/16,y-section.y/16)
    if(!src.every((c,i)=>c===actual[i]))throw Error('Mt. Chimney tile mismatch '+[x,y])
   }
   // The basin moves three rows south. All four frames should animate
   // the lava there without replacing any rock or equipment pixels.
   const colors=new Set([0xc83000,0xf09000,0xf01818,0x903000])
   const molten=[0,1,2,3].map(i=>{
    const canvas=landscape(section,100+270*i)
    return canvas.getContext('2d').getImageData(105*16-section.x,28*16-section.y,13*16,8*16).data
   })
   let changes=0
   for(let j=0;j<molten[0].length;j+=4){
    const rgb=molten.map(f=>f[j]*65536+f[j+1]*256+f[j+2])
    if(rgb.every(v=>v===rgb[0]))continue
    if(!rgb.every(v=>colors.has(v)))throw Error('Lava animation crossed the rim '+rgb)
    changes++
   }
   if(changes<40)throw Error('Missing regional lava animation '+changes)
   // Follow the entire exposed contour. The Route 112 corners must keep
   // their original rock pixels and show Route 113 ash through the gaps.
   const route112=areas.find(a=>a.file==='Route112').img
   const ash=pixels(areas.find(a=>a.file==='Route113').img,21,5)
   const terrainAt=(x,y)=>pixels(section.img,x-section.x/16,y-section.y/16)
   for(const [start,end,y,left,right] of [
    [94,96,23,true,false],[97,121,22,true,false],[122,124,22-9/16,true,false],
    [125,136,21-9/16,true,true],[137,148,22-9/16,false,true],
    [149,154,23-9/16,false,true],[155,159,24-9/16,false,true]
   ]){
    for(let x=start;x<=end;x++){
     const [u,v]=left&&x===start?[25,8]:right&&x===end?[13,5]:[10,5]
     const edge=pixels(route112,u,v),actual=terrainAt(x,y)
     for(let i=0;i<edge.length;i+=4){
      const expected=edge[i+1]>edge[i]?ash:edge
      for(let j=i;j<i+4;j++)if(actual[j]!==expected[j])throw Error('Broken north rim '+[x,y])
     }
    }
   }
   // The station capture starts 9px into a metatile. Check both sides
   // of the steps, the level landings and the unchanged lower approach.
   const ridgeTile=(x,row,col,sourceRow,crop=9)=>{
    const original=pixels(peak.img,col,sourceRow-crop/16)
    const actual=terrainAt(x,row-5-9/16)
    if(!original.every((c,i)=>c===actual[i]))throw Error('Cut summit tile '+[x,row])
   }
   for(const args of [[122,28,0,18],[122,29,3,26],[124,29,26,27],[131,29,4,26],
     [131,30,3,26],[128,27,5,28],[128,28,8,28],[146,28,26,27],[146,29,8,10,8],
     [146,30,26,27],[148,28,29,26],[149,30,29,26],[159,30,31,28],[159,31,29,26]])ridgeTile(...args)
   for(let x=134;x<=156;x++)for(let row=31;row<=32;row++)ridgeTile(x,row,x-120,row)
   // The station capture and pass have different tile origins. Check
   // full corners on each grid, including the turns on both sides of
   // the cable and both landings above the Route 112 forest.
   for(const [x,col,row] of [[135,3,26],[140,20,41],[148,29,26]])ridgeTile(x,41,col,row)
   for(const [x,y,col,row,crop] of [[128,41,7,10,8],[129,42,7,10,8],[129,44,3,18,9],[130,48,3,18,9]]){
    const src=pixels(peak.img,col,row-crop/16),actual=terrainAt(x,y)
    if(!src.every((c,i)=>actual[i]===c))throw Error('Cut station slope '+[x,y])
   }
   const pass=areas.find(a=>a.file==='JaggedPass').img
   const route=areas.find(a=>a.file==='Route112')
   const passTile=(x,y,u,v)=>{
    const actual=x<160?terrainAt(x,y):pixels(surface.get(route).img,x-route.x/16,y-route.y/16)
    if(!pixels(pass,u,v).every((c,i)=>actual[i]===c))throw Error('Cut pass tile '+[x,y])
   }
   for(const [x,y] of [[139,38],[142,38],[134,44],[150,45],[142,49],[151,53],[156,55]])
    passTile(x,y,x-127,y-31)
   for(let y=41;y<=45;y++)for(let x=151;x<=156;x++)passTile(x,y,x-127,y-31)
   for(const [x,y] of [[156,58],[162,60],[166,65]]){
    for(let i=0;i<2;i++){
     passTile(x+i,y,13+i,13)
     passTile(x+i,y-1,12,0)
     if(y!==65)passTile(x+i,y+1,12,0)
    }
   }
   const chimney=actors.filter(a=>a.file===peak.file)
   for(const [u,v,y] of [[13,6,31],[14,7,32],[12,11,36],[7,7,29],[23,19,41]]){
    const a=chimney.find(a=>a.objects.some(o=>o.x===u&&o.y===v))
    if(!a||a.y/16+v!==y)throw Error('Wrong crater ledge '+[u,v])
   }
   const files=[[439,112],[442,129],[421,101],[110,29],[137,31],[140,36],[140,38],[166,65],[166,66],[144,67]]
   for(const a of actors)for(const o of a.objects){
    if(at(a.x/16+o.x+.5,a.y/16+o.y+.5)!==a.file)throw Error('Displaced actor '+[a.file,o.title,o.x,o.y])
   }
   for(const [a,alt] of surface){
    // Land stamps remain static. A rebuilt coastline can explicitly
    // assign new animated 8px water patches outside the city.
    const waves=new Set()
    for(const xy of Object.values(alt.patches||{}))for(let j=0;j<xy.length;j+=2)waves.add(xy[j+1]*a.w+xy[j])
    const ctx=Object.assign(document.createElement('canvas'),{width:a.w,height:a.h}).getContext('2d',{willReadFrequently:true})
    function read(img){
     ctx.drawImage(img,0,0)
     return new Uint32Array(ctx.getImageData(0,0,a.w,a.h).data.buffer)
    }
    const before=read(a.img),after=read(alt.img)
    let diff=0
    for(let i=0;i<before.length;i++)if(before[i]!==after[i])diff++
    if(!diff)throw Error('Missing mountain '+a.file)
    for(const t of [0,456,1040]){
     const frame=read(landscape(alt,t)||alt.img)
     for(let i=0;i<before.length;i++)
      if(before[i]!==after[i]&&frame[i]!==after[i]&&!waves.has((Math.floor(i/a.w)&~7)*a.w+(i%a.w&~7)))
       throw Error('Animation overwrote mountain '+a.file)
    }
   }
   return files.map(([u,v])=>at(u+.5,v+.5))
  })
  assert.deepEqual(locations,['MtPyre-Peak(2)','MtPyre-Peak(2)','Route122','MtChimney-Peak','MtChimney-Peak','MtChimney-Peak','JaggedPass','JaggedPass','Route112','LavaridgeTown'])
  const state=()=>p.evaluate(()=>testMap.state())
  const clickAt=async(u,v,file,key)=>{
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   const [x,y]=await p.evaluate(([u,v])=>testMap.point(u+.5,v+.5),[u,v])
   const box=await p.locator('#scene').boundingBox()
   await p.mouse.click(box.x+x,box.y+y)
   assert.deepEqual(await state(),[file,key,false])
   await p.waitForFunction(()=>document.querySelector('#play').getAttribute('aria-label')==='Pause')
   await p.click('#play')
  }
  // The Orb Keeper occupies (439,112). Click bare summit ground beside them.
  await clickAt(438,112,'MtPyre-Peak(2)','2-18')
  await p.click('#fill')
  assert.equal(await p.evaluate(()=>testMap.at(439,112)),'Route122')
  await p.click('#fill')
  assert.equal(await p.evaluate(()=>testMap.at(439,112)),'MtPyre-Peak(2)')
  await p.evaluate(()=>location.hash='ChimneyCrater')
  await p.waitForFunction(()=>testMap.state()[0]==='MtChimney-Peak')
  await clickAt(110,30,'MtChimney-Peak','1-46')
  await p.evaluate(()=>location.hash='MtChimney')
  await p.waitForFunction(()=>testMap.state()[0]==='MtChimney-Peak')
  await clickAt(137,31,'MtChimney-Peak','1-46')
  await clickAt(140,38,'JaggedPass','1-23')
  for(const name of ['MtChimney-Peak','JaggedPass','MtPyre-Peak(1)','MtPyre-Peak(2)']){
   const i=await p.evaluate(n=>testMap.areas.findIndex(a=>a.file===n),name)
   await p.selectOption('#place',String(i))
   const [f,,detail]=await state()
   assert.equal(f,name)
   assert.equal(detail,true)
  }
  await p.evaluate(()=>location.hash='JaggedPass')
  await p.waitForFunction(()=>testMap.state()[0]==='JaggedPass'&&!testMap.state()[2])
  assert.deepEqual(errors,[])
  console.log('Mountain placement, actor anchors, animation, clicks, music and separate views passed.')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
