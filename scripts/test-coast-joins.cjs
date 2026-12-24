// Test the composited coast and ocean grid against the original Emerald
// animation. Run with the local map server listening on port 8767.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({reducedMotion:'reduce'})
  const url='http://127.0.0.1:8767/',errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  await p.route(url,async r=>{
   const res=await r.fetch()
   const hook='window.shore={world,regionLayers:regionLayers.map(a=>habitatLayers.get(a)||a),surface,ocean,frameMs,landscape}'
   await r.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  await p.goto(url)
  await p.waitForFunction(()=>window.shore)
  const result=await p.evaluate(async()=>{
   const {world,regionLayers,surface,ocean,frameMs,landscape}=window.shore
   const layers=regionLayers.map(a=>surface.get(a)||a)
   const source=new Map(world.areas.map(a=>[a.file,a]))
   const {groups,locations,stillOceanEdges}=await (await fetch('/animations/tiles.json')).json()
   const canvas=document.createElement('canvas'),g=canvas.getContext('2d',{willReadFrequently:true})
   const image=(a,t)=>t===null?a.img:landscape(a,t)||a.img
   function pixels(img,x,y,w,h){
    canvas.width=w;canvas.height=h
    g.drawImage(img,-x,-y)
    return new Uint32Array(g.getImageData(0,0,w,h).data.buffer)
   }
   function match(data,width,x,y,ref){
    for(let i=0;i<ref.length;i++)if(data[(y+(i>>3))*width+x+i%8]!==ref[i])return false
    return true
   }
   // Identify plain water by all eight frames, independently of the
   // generated cache's list of paused fixes. Surf and reefs have their
   // own clock or occlusion mask and must never be treated as open sea.
   const atlas=new Image()
   atlas.src='/animations/tiles.png'
   await atlas.decode()
   const sheet=pixels(atlas,0,0,atlas.width,atlas.height)
   const tile=id=>[id%128*8,Math.floor(id/128)*8]
   const frames=Array.from({length:8},(_,i)=>(i+.5)*frameMs)
   const phases=[null,...frames].map(t=>[0,8].map(x=>pixels(image(ocean,t),x,0,8,8)))
   const waves=new Set()
   groups.forEach(([period,offset,lag,n,alt,start,key,overlay],id)=>{
    if(key!=='General_Water'||overlay||n!==8||period!==16||offset!==1||lag||alt)return
    if([0,1].some(q=>frames.every((_,i)=>match(sheet,atlas.width,...tile(start+i),phases[i+1][q]))))waves.add(id)
   })
   let aligned=0,edges=0
   for(const a of layers){
    const xy=[]
    for(const [id,p] of Object.entries(a.patches??locations[a.file]??{})){
     if(waves.has(Number(id)))for(let i=0;i<p.length;i+=2)xy.push(p[i],p[i+1])
    }
    if(!xy.length)continue
    for(const t of a.patches?[null,...frames]:[null]){
     // Native maps own their animation layout. The global checkerboard
     // applies to every relocated quadrant, including half-tile stamps.
     const data=pixels(image(a,t),0,0,a.w,a.h),ref=phases[t===null?0:1+frames.indexOf(t)]
     for(let i=0;i<xy.length;i+=2){
      const x=xy[i],y=xy[i+1],u=x+a.x,v=y+a.y
      if(!match(data,a.w,x,y,ref[((u+v)/8)&1]))throw Error('Wave mismatch '+[a.file,u/16,v/16,t])
      if(t===null)aligned++
     }
    }
   }
   for(const [file,xy] of Object.entries(stillOceanEdges)){
    const a=source.get(file)
    for(let i=0;i<xy.length;i+=2){
     const x=xy[i],y=xy[i+1],data=pixels(a.img,x,y,8,8)
     if(!match(data,8,0,0,phases[0][((x+y)/8)&1]))throw Error('Paused edge '+[file,x,y])
     edges++
    }
   }
   const samples=[
    // The dry ledge above Route 115 and the lit bank below it.
    [0,39,'Route118',30,2.5],[1,39,'Route118',31,2.5],[1,39.5,'Route118',29,0],
    // Sand must touch west-facing surf only, not foam over rock.
    [158,211,'Route109',24.5,32],[158.5,211,'Route109',25,32],
    // The beach at Route 131 turns over a continuous thin rear edge.
    [513.5,257.5,'Route109',30,35],[514,259,'Route119',7,16,2],[514.5,259,'Route119',7.5,16,2],
    [514.5,259.125,'Route119',.5,35.125],[36,26,'Route114',32.5,33,2],
    [-1,157,'RustboroCity',2,30],[196,217.5,'MossdeepCity',73,8],
    [799,179,'Route118',5.5,0],[799.5,179,'Route109',30,35],[799,179.5,'Route110',4,59.5],
    // Narrow coves keep a strip of water between moving foam and boulders.
    [510,312,'Route109',2,0],[276,186,'Route109',2,0],[267,199,'Route109',2,0],
    // Route 126's inside lips survive the second limestone pass.
    [538,193,'Route126',26,50],[608,197,'Route126',59,51]
   ]
   for(const [y,foot] of [[162,165],[262,264]]){
    samples.push([199.5,y,'Route118',31,2.5],[199.5,y+1,'Route118',29,.5],
     [199,y+1.5,'Route109',27,35],[199.5,foot,'Route119',19.5,31])
   }
   // The reef spans two complete rows at Emerald's Route 106 (10,7).
   for(let j=0;j<4;j++)for(let i=0;i<4;i++)samples.push([10+i/2,347+j/2,'Route106',14+i/2,8+j/2])
   for(const t of [null,...frames])for(const [x,y,file,u,v,h=8] of samples){
    const ref=pixels(image(source.get(file),t),u*16,v*16,8,h)
    canvas.width=canvas.height=8
    for(const a of layers){
     const i=x*16-a.x,j=y*16-a.y
     if(i>=0&&j>=0&&i<a.w&&j<a.h)g.drawImage(image(a,t),-i,-j)
    }
    if(!match(new Uint32Array(g.getImageData(0,0,8,8).data.buffer),8,0,0,ref))
     throw Error('Shore mismatch '+[x,y,file,u,v,t])
   }
   return {aligned,edges,samples:samples.length,phases:phases.length}
  })
  assert.deepEqual(errors,[])
  assert(result.aligned>100000&&result.edges>1000,'Expected complete coast and paused wave metadata')
  console.log(result)
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
