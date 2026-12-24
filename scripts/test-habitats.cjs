// Compare every chunk before packing and after switching, including seams.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1280,height:840},reducedMotion:'reduce'})
  const url=process.env.MAP_ORIGIN||'http://127.0.0.1:8767'
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  p.setDefaultTimeout(20000)
  await p.route(url+'/southwest.js',async route=>{
   const response=await route.fetch()
   const body=(await response.text()).replace(' base.img.width=0',`
    const pixels=a=>new Uint32Array(a.img.getContext('2d').getImageData(0,0,a.w,a.h).data.buffer)
    const original=pixels(base),updated=pixels(rich)
    base.img.width=0`).replace(' return sheet.width*sheet.height',`
    for(const [a,ref] of [[base,original],[rich,updated]]){
     const result=pixels(a)
     for(let i=0;i<ref.length;i++){
      if(original[i]>>>24!==updated[i]>>>24)throw Error('Coverage changed '+[a.x,a.y,i])
      if(result[i]!==ref[i])throw Error('Bad switch '+[a===base,(a.x+i%a.w)/16,(a.y+Math.floor(i/a.w))/16])
     }
    }
    window.checked=(window.checked||0)+1
    return sheet.width*sheet.height`)
   await route.fulfill({response,body})
  })
  await p.route(url+'/',async route=>{
   const response=await route.fetch()
   const body=(await response.text()).replace('</script>',`window.audit={
    ids:[...destinationsByHabitat.keys()],count:pilots.layers.size,bytes:pilots.savedPixels*4,
    berries:pilots.orchard.objects.length,
    camera:()=>[x,y,z,trackKey,playing],
    capture:()=>canvas.toDataURL()
   }</script>`)
   await route.fulfill({response,body})
  })
  await p.goto(url+'/')
  await p.waitForFunction(()=>window.audit)
  const report=await p.evaluate(()=>({...audit,checked:window.checked,camera:null,capture:null}))
  assert.equal(report.checked,report.count)
  assert.equal(report.berries,24)
  assert(report.ids.length>=23)
  for(const id of report.ids){
   await p.evaluate(id=>location.hash=id,id)
   await p.waitForFunction(id=>document.querySelector('#place').value===id,id)
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   await p.evaluate(()=>{window.initial=audit.capture();window.camera=audit.camera()})
   await p.evaluate(()=>document.querySelector('#fill').click())
   assert(await p.evaluate(()=>initial!==audit.capture()),'Empty habitat '+id)
   await p.evaluate(()=>document.querySelector('#fill').click())
   assert(await p.evaluate(()=>initial===audit.capture()&&camera.every((v,i)=>v===audit.camera()[i])),'Changed camera or pixels '+id)
  }
  assert.deepEqual(errors,[])
  console.log(report.checked,'terrain chunks,',report.ids.length,'camera views,',report.berries,'berry trees,',Math.round(report.bytes/1e6),'MB comparison sheets')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
