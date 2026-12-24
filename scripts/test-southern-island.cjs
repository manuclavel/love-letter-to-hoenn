// Run against the local map server in Chrome.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1250,height:890},reducedMotion:'reduce'})
  const url='http://127.0.0.1:8767/?debug',errors=[]
  p.setDefaultTimeout(9000)
  p.on('pageerror',err=>errors.push(err.message))
  await p.route(url,async route=>{
   const res=await route.fetch()
   const hook=`window.probe={
    southern,areas,landscape,frameMs,visible,world,canvas,scene,source:()=>current?.source,
    at:(u,v)=>areas[hit(x+u*16*z,y+v*16*z)]?.file,
    point:(u,v)=>[x+u*16*z,y+v*16*z],
    state:()=>[areas[selected].file,trackKey,!!detail,playing,current?.key]
   }`
   await route.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  await p.goto(url+'#SouthernIsland')
  const ready=()=>p.waitForFunction(()=>window.probe&&document.querySelector('#sign').textContent==='Southern Island'&&probe.southern.actors.objects.every(a=>probe.visible.some(o=>o.title===a.title)))
  await ready()
  await p.fill('#volume','0')
  const label=()=>p.locator('#place option:checked').textContent()
  const state=()=>p.evaluate(()=>probe.state())
  assert.equal(await label(),'Southern Island')
  assert.equal(await p.locator('#place option:checked').evaluate(o=>o.parentElement.label),'Islands and Sky Pillar')
  assert.equal(await p.locator('#place option[value="SouthernIsland"]').count(),1)
  assert.equal(await p.textContent('#track'),'Abandoned Ship')
  assert.deepEqual((await state()).slice(0,4),['SouthernIsland-1','2-40',false,false])
  const result=await p.evaluate(()=>{
   const {areas,world,at,frameMs,landscape,southern}=probe
   const {layer,exterior,actors}=southern
   const grove=areas.find(a=>a.file==='SouthernIsland-2')
   const X=actors.x/16,Y=actors.y/16
   for(const a of world.areas){
    if(layer.x<a.x+a.w&&layer.x+layer.w>a.x&&layer.y<a.y+a.h&&layer.y+layer.h>a.y)throw Error('Overlap with '+a.file)
   }
   const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
   ctx.canvas.width=layer.w;ctx.canvas.height=layer.h
   ctx.drawImage(layer.img,0,0)
   const image=ctx.getImageData(0,0,layer.w,layer.h).data
   // The exterior has both open sea and a band of shadow beside the pier.
   // Neither should grab clicks except beneath the actual ship.
   const sea=pixels(exterior.img,0,26,1,1)
   const shadow=pixels(exterior.img,18,21,1,1)
   const rgba=new Uint32Array(image.buffer)
   const ship=actors.objects.find(o=>o.asset==='misc-ss_tidal.png')
   function matches(i,j,tile){
    return tile.every((color,k)=>rgba[(j+(k>>4))*layer.w+i+k%16]===color)
   }
   for(let j=0;j<layer.h;j+=16)for(let i=0;i<layer.w;i+=16){
    let alpha=0
    for(let v=j;v<j+16;v++)for(let u=i;u<i+16;u++)alpha+=image[4*(v*layer.w+u)+3]
    if(alpha!==0&&alpha!==255*256)throw Error('Partial tile '+[i,j])
    const selected=at((layer.x+i+8)/16,(layer.y+j+8)/16)===exterior.file
    const u=(layer.x+i-actors.x)/16,v=(layer.y+j-actors.y)/16
    const hull=v<=ship.y&&(ship.y-v)*16<ship.h&&Math.abs(u-ship.x)*16<=ship.w/2
    const land=alpha>0&&!matches(i,j,sea)&&!matches(i,j,shadow)
    if(selected!==(land||hull))throw Error('Selection differs from the coast '+[u,v])
   }
   // The original dock, the open path and the forest all select one song.
   for(const [u,v] of [[15,-20],[0,-4],[-3,2],[14,-3],[14,4],[15,5],[16,7],[24,11],[29,18],[27,19],[15,21],[13,25]]){
    if(at(X+u+.5,Y+v+.5)!==exterior.file)throw Error('Missed land '+[u,v])
   }
   for(const [u,v] of [[2,-19],[-5,0],[32,16],[22,23],[6,25],[13,26]]){
    if(at(X+u+.5,Y+v+.5)===exterior.file)throw Error('Captured sea '+[u,v])
   }
   function pixels(source,x,y,w,h){
    ctx.clearRect(0,0,w*16,h*16)
    ctx.drawImage(source,-x*16,-y*16)
    return new Uint32Array(ctx.getImageData(0,0,w*16,h*16).data.buffer)
   }
   let changes=0,previous
   for(const time of [null,...Array.from({length:16},(_,i)=>(i+.5)*frameMs)]){
    const frame=a=>time===null?a.img:landscape(a,time)||a.img
    function match(a,x,y,u,v,w,h){
     const ref=pixels(frame(a),x,y,w,h)
     const actual=pixels(frame(layer),X+u-layer.x/16,Y+v-layer.y/16,w,h)
     if(!ref.every((v,i)=>actual[i]===v))throw Error('Source changed '+[a.file,u,v,time])
     if(a===grove){
      if(previous&&actual.some((v,i)=>previous[i]!==v))changes++
      previous=actual
     }
    }
    match(grove,4,5,5,-9,19,12)
    match(exterior,0,7,0,7,33,19)
    for(const u of [14,15])for(let v=4;v<=6;v++)match(exterior,14,8,u,v,1,1)
   }
   return {changes,X,Y}
  })
  assert(result.changes>0)
  const {X,Y}=result
  const xy=await p.evaluate(([x,y])=>probe.point(x,y),[X+14.5,Y-2.5])
  await p.locator('#scene').click({position:{x:xy[0],y:xy[1]}})
  await p.waitForFunction(()=>probe.state()[4]==='2-40')
  assert.equal((await state())[3],true)
  const source=await p.evaluateHandle(()=>probe.source())
  await p.click('#fill')
  assert.equal(await label(),'Southern Island exterior')
  assert.equal((await state())[2],true)
  await p.click('#fill')
  await ready()
  assert.equal((await state())[3],true)
  assert(await p.evaluate(first=>probe.source()===first,source),'Music restarted on fill toggle')
  await p.click('#play')
  for(const [file,text] of [['SouthernIsland-2','Southern Island interior'],['SouthernIsland-1','Southern Island exterior']]){
   await p.evaluate(file=>location.hash=file,file)
   await p.waitForFunction(file=>probe.state()[0]===file&&probe.state()[2],file)
   assert.equal(await label(),text)
  }
  // Check phone framing with the public viewport, without the debug toolbar.
  await p.evaluate(()=>document.querySelector('.tools').hidden=true)
  for(const [width,height] of [[390,844],[740,360]]){
   await p.setViewportSize({width,height})
   // The map's ResizeObserver fits the region on the next layout pass.
   await p.waitForFunction(()=>probe.canvas.width===Math.round(probe.scene.clientWidth*devicePixelRatio)&&
    probe.canvas.height===Math.round(probe.scene.clientHeight*devicePixelRatio))
   await p.keyboard.press('Escape')
   await p.selectOption('#place',{label:'Southern Island'})
   await ready()
   const framed=await p.evaluate(()=>{
    const {view}=probe.southern
    const [l,t]=probe.point(view.x/16,view.y/16)
    const [r,b]=probe.point((view.x+view.w)/16,(view.y+view.h)/16)
    return l>=0&&t>=0&&r<=probe.scene.clientWidth&&b<=probe.scene.clientHeight
   })
   assert(framed,'Clipped on '+width)
  }
  assert.deepEqual(errors,[])
  console.log('Southern Island joins, animation, clicks, music, original views and phone framing passed.',result)
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
