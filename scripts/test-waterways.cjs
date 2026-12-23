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
  const result=await page.evaluate(()=>{
   const {terrain,world,surface,landscape,frameMs}=window.hydro
   const layers=[...terrain,...world.areas.map(a=>surface.get(a)||a),window.hydro.tower.model]
   const canvas=document.createElement('canvas')
   const ctx=canvas.getContext('2d',{willReadFrequently:true})
   function trace(name,left,top,w,h,points,time,drop){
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
     let blue=0
     for(let j=0;j<16;j++)for(let i=0;i<16;i++){
      const p=4*(((y-top)*16+j)*w*16+(x-left)*16+i)
      const r=pixels[p],g=pixels[p+1],b=pixels[p+2]
      if(b>95&&b>r+30&&b>g+15&&pixels[p+3]===255)blue++
     }
     if(blue>128)water[index(x,y)]=1
    }
    const queue=[]
    function visit(i){
     if(water[i]===1){water[i]=2;queue.push(i)}
    }
    function flood(){
     queue.length=0
     visit(index(...points[0]))
     for(let n=0;n<queue.length;n++){
      const i=queue[n]
      if(i%w>0)visit(i-1)
      if(i%w<w-1)visit(i+1)
      visit(i-w)
      visit(i+w)
     }
    }
    flood()
    for(const point of points)if(water[index(...point)]!==2)
     throw Error(name+' disconnected at '+point+' time '+time+' after '+queue.length+' tiles')
    const count=queue.length
    if(drop){
     // Blocking one row of the waterfall must isolate the pond from the sea.
     for(const i of queue)water[i]=1
     const [x,y,width]=drop
     water.fill(0,index(x,y),index(x+width,y))
     flood()
     if(water[index(...points.at(-1))]===2)throw Error(name+' bypasses the falls at '+time)
    }
    return count
   }
   const frames=[null,...Array.from({length:8},(_,i)=>(i+.5)*frameMs)]
   // Follow both sides of the flared mouth down to Route 119's narrow
   // channel. An open center alone would miss a clipped or blocked bank.
   const river=[[296,-15],[290,-12],[303,-12],[291,-9],[299,-9],[293,-6],[298,-6],
    [295,-4],[297,-4],[296,0],[297,0],[298,28],[298,38],[302,81],[302,96],
    [287,110],[275,112],[268,124],[263,144],[263,158],[263,164]]
   return frames.map(time=>[
    trace('Fortree to Mauville',251,-17,69,186,river,time),
    trace('Route 114',16,4,43,27,[
     [50,7],[50,11],[51,22],[46,17],[40,17],[35,17],[31,17],
     [31,20],[31,21],[31,22],[31,24],[24,24],[18,16]
    ],time,[30,21,4]),
    trace('Safari Zone',502,35,42,18,[[509,46],[516,45],[520,44],[528,44],[541,45]],time),
    trace('Sky Pillar channel',514,208,63,54,[[517,213],[526,217],[534,224],[541,233],[544,249],[542,259],[541,226],[546,227],[555,231],[574,239]],time)
   ])
  })
  assert.equal(result.length,9)
  assert.deepEqual(errors,[])
  console.log('Three waterways and the Sky Pillar channel passed in still mode and all eight wave phases.')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
