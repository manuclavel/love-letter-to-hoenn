const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1280,height:840},reducedMotion:'reduce'})
  const url=(process.env.MAP_ORIGIN||'http://127.0.0.1:8767')+'/'
  const errors=[]
  p.on('pageerror',e=>errors.push(e.stack))
  await p.route(url,async r=>{
   const res=await r.fetch()
   const hook=`window.cam={
    areas,extras,caves,canvas,loadMap,adjust,
    zoomOut(){
     const room=detail,door=arrival?.door
     if(!room.hill&&!door&&!room.parent&&!regionalOrigin(room))throw Error('Missing placement '+room.file)
     adjust(W/2,H/2,min/z*.9)
     if(detail||!Number.isFinite(x+y+z))throw Error('Failed handoff '+room.file)
     if(door&&door!==arrival?.door)throw Error('Wrong exit '+room.file)
    },
    view:()=>[detail?.file,x,y,z,W,H],
    open(a){
     const group=caves.byRoom.get(a)
     arrival=group?{group,door:group.doors[0]}:null
     focusLocation(areas.indexOf(a))
    }
   }`
   await r.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  await p.goto(url)
  await p.waitForFunction(()=>window.cam)
  const count=await p.evaluate(async()=>{
   const {extras,canvas,loadMap,open,adjust}=cam
   const ctx=canvas.getContext('2d')
   const sample=document.createElement('canvas')
   sample.width=80;sample.height=50
   const g=sample.getContext('2d')
   for(const a of extras){
    // Trainer Hill variants are decoded by trainerHill, without standalone PNGs.
    if(!a.ready)await loadMap(a)
    if(!a.img?.naturalWidth)throw Error('Missing image '+a.file)
    if(!a.border)throw Error('Missing border '+a.file)
    open(a)
    if(cam.view()[0]!==a.file)continue
    for(const dir of [-1,1]){
     adjust(0,0,dir<0?1:4,dir*100000,dir*100000)
     g.drawImage(ctx.canvas,0,0,80,50)
     const data=g.getImageData(0,0,80,50).data
     for(let i=0;i<data.length;i+=4)if(data[i+3]!==255)throw Error('Unpainted background '+a.file)
     for(const x of [0,79]){
      let dark=0
      for(let y=0;y<50;y++){
       const i=(y*80+x)*4
       if(data[i]+data[i+1]+data[i+2]<10)dark++
      }
      if(dark>40)throw Error('Black edge '+a.file)
     }
    }
    cam.zoomOut()
   }
   return extras.length
  })
  for(const [width,height] of [[1366,840],[390,844]]){
   await p.setViewportSize({width,height})
   await p.waitForFunction(w=>cam.view()[4]===w,width)
   await p.evaluate(()=>cam.open(cam.areas.find(a=>a.file==='MeteorFalls_1F_1R')))
   const y=await p.evaluate(()=>cam.view()[2])
   await p.mouse.move(width/2,height/2)
   await p.mouse.wheel(0,-300)
   await p.waitForFunction(y=>cam.view()[2]>y,y,{timeout:3000})
   await p.keyboard.press('ArrowUp')
   const door=p.locator('#passages [data-target="MeteorFalls_1F_2R"]').first()
   await door.focus()
   if(width===1366)await p.keyboard.press('a')
   else await door.click({timeout:3000})
   assert.equal(await p.evaluate(()=>cam.view()[0]),'MeteorFalls_1F_2R')
  }
  assert.deepEqual(errors,[])
  console.log(count,'layouts checked, desktop and mobile scroll and click passed')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
