// Trace continuous water on the actual composited atlas at native scale.
// A one-pixel sliver around the edge of a boulder is not a channel.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({reducedMotion:'reduce'})
  const url='http://127.0.0.1:8767/',errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.route(url,async route=>{
   const res=await route.fetch()
   const hook='window.hydro={terrain,world,surface,landscape,frameMs,tower}'
   await route.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  await page.goto(url)
  await page.waitForFunction(()=>window.hydro)
  const result=await page.evaluate(async()=>{
   const {terrain,world,surface,landscape,frameMs}=window.hydro
   const layers=[...terrain,...world.areas.map(a=>surface.get(a)||a),window.hydro.tower.model]
   const canvas=document.createElement('canvas')
   const ctx=canvas.getContext('2d',{willReadFrequently:true})
   // Read the falls from the actual animation assignments, including
   // generated terrain and replacement surfaces. One row is one drop.
   const {groups,locations}=await (await fetch('/animations/tiles.json')).json()
   const falls=new Set()
   const key=(x,y)=>y*1024+x
   for(const a of layers){
    for(const [id,xy] of Object.entries(a.patches??locations[a.file]??{})){
     if(groups[id][6]!=='General_Waterfall')continue
     for(let i=0;i<xy.length;i+=2)
      falls.add(key(Math.floor((a.x+xy[i])/16),Math.floor((a.y+xy[i+1])/16)))
    }
   }
   function trace(name,left,top,w,h,points,time){
    canvas.width=w*16
    canvas.height=h*16
    for(const a of layers){
     const x=a.x-left*16,y=a.y-top*16
     if(x+a.w<=0||x>=canvas.width||y+a.h<=0||y>=canvas.height)continue
     ctx.drawImage(time===null?a.img:landscape(a,time)||a.img,x,y)
    }
    const pixels=ctx.getImageData(0,0,w*16,h*16).data
    const index=(x,y)=>(y-top)*w+x-left
    const water=new Uint8Array(w*h)
    for(let y=top;y<top+h;y++)for(let x=left;x<left+w;x++){
     // Water runs below the opaque decks of the two Route 119 bridges.
     if(x>=296&&x<=300&&y>=33&&y<=34||x>=301&&x<=303&&y>=84&&y<=85){
      water[index(x,y)]=1
      continue
     }
     let blue=0,foam=0
     for(let j=0;j<16;j++)for(let i=0;i<16;i++){
      const p=4*(((y-top)*16+j)*w*16+(x-left)*16+i)
      const r=pixels[p],g=pixels[p+1],b=pixels[p+2]
      if(b>95&&b>r+30&&b>g+15&&pixels[p+3]===255)blue++
      // The white landing foam at Ever Grande is pale blue.
      if(b>r+5&&b>=g&&pixels[p+3]===255)foam++
     }
     if(blue>128||falls.has(key(x,y))&&foam>128)water[index(x,y)]=1
    }
    // Flood from sea level. An east/west step stays level, a southward
    // step off a waterfall row drops one, and the reverse climbs one.
    // Reaching the same tile at two heights exposes a bypass.
    const queue=[],height=new Int16Array(w*h)
    function visit(i,z){
     if(!water[i])return
     if(water[i]===2){
      if(height[i]!==z)throw Error(name+' inconsistent level at '+[left+i%w,top+Math.floor(i/w),height[i],z,time])
      return
     }
     if(z<0)throw Error(name+' falls below sea level at '+[left+i%w,top+Math.floor(i/w),time])
     water[i]=2
     height[i]=z
     queue.push(i)
    }
    visit(index(...points[0]),0)
    for(let n=0;n<queue.length;n++){
     const i=queue[n],x=left+i%w,y=top+Math.floor(i/w),z=height[i]
     // A cliff face and the flat water beside it (notably the spray
     // at Battle Frontier) only meet at the lip or the landing.
     const falling=falls.has(key(x,y))
     if(i%w>0&&falling===falls.has(key(x-1,y)))visit(i-1,z)
     if(i%w<w-1&&falling===falls.has(key(x+1,y)))visit(i+1,z)
     visit(i-w,z+Number(falls.has(key(x,y-1))))
     visit(i+w,z-Number(falling))
    }
    for(const [x,y,z] of points){
     const i=index(x,y)
     if(water[i]!==2)throw Error(name+' disconnected at '+[x,y,time])
     if(z!==undefined&&height[i]!==z)
      throw Error(name+' expected height '+z+' at '+[x,y]+', got '+height[i]+' at '+time)
    }
    return queue.length
   }
   const frames=[null,...Array.from({length:8},(_,i)=>(i+.5)*frameMs)]
   // Both coasts must be at zero, even when the path is continuous.
   const river=[[273,-20,0],[270,-15,0],[275,-14,0],[274,-7,0],[280,-4,0],
    [286,-6,0],[286,-16,8],[293,-20,8],[296,0,8],[297,0,8],
    [298,24,8],[298,28],[298,38,4],[302,78,4],[302,81],[302,96,0],
    [287,110],[275,112],[268,124],[263,144],[263,158],[263,164,0]]
   // Every column of the north waterfall must drop eight levels.
   for(let j=0;j<8;j++)for(let i=0;i<9;i++)river.push([282+i,-14+j,8-j])
   return frames.map(time=>[
    trace('Fortree to Mauville',251,-28,69,197,river,time),
    trace('Route 114',16,4,43,27,[
     // Follow the rebuilt western outlet through its bend. Only the
     // original waterfall above the pond remains on the new route.
     [18,26,0],[24,24,0],[25,22,0],[26,20,0],[28,18,0],[31,17,0],
     [35,17,0],[40,17,0],[46,17,0],[51,22,0],[50,13,0],[50,12,1],
     [50,11,2],[50,10,3],[50,7,3]
    ],time),
    trace('Safari Zone',502,22,42,34,[[541,45,0],[528,44],[520,44],[516,45],[509,46,0],[506,35,3]],time),
    trace('Ever Grande',766,230,30,29,[[780,253,0],[780,239,9]],time),
    trace('Battle Frontier',630,368,32,28,[[642,393,0],[643,386,4]],time),
    trace('Sky Pillar channel',514,208,63,54,[[517,213,0],[526,217],[534,224],[541,233],[544,249],[542,259],[541,226],[546,227],[555,231],[574,239,0]],time)
   ])
  })
  assert.equal(result.length,9)
  assert.deepEqual(errors,[])
  console.log('Water connectivity, both ocean outlets and waterfall elevations passed in still mode and all eight wave phases.')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
