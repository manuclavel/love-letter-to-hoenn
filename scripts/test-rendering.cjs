// Compare every animated surface with the unbatched 8px draw path.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({reducedMotion:'reduce'})
  const url='http://127.0.0.1:8767/'
  await page.route(url,async route=>{
   const res=await route.fetch()
   await route.fulfill({response:res,body:(await res.text()).replace('</script>',
    'await Promise.all(areas.filter(a=>a.indoor&&!a.ready).map(loadMap));window.surfaces=[...terrain,...areas,island,...surface.values(),southern.layer,ocean]</script>')})
  })
  await page.route(url+'motion.js',async route=>{
   const res=await route.fetch()
   await route.fulfill({response:res,body:await res.text()+'\nexport {layers}'})
  })
  await page.route('**/single.js',async route=>{
   const res=await route.fetch({url:url+'motion.js'})
   const code=await res.text()
   const single=code.replace('renderPlan(a,locationsByGroup).map(e=>({...e,last:null}))',
    'Object.entries(locationsByGroup).map(([id,xy])=>({group:groups[id],xy}))')
   assert.notEqual(single,code)
   await route.fulfill({response:res,body:single})
  })
  await page.goto(url)
  await page.waitForFunction(()=>window.surfaces)
  const result=await page.evaluate(async()=>{
   const {landscape,frameMs,layers}=await import('/motion.js')
   const {landscape:single}=await import('/single.js')
   const read=c=>new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer)
   let count=0,pixels=0
   for(const tick of [0,17,133]){
    for(const a of window.surfaces){
     const t=tick*frameMs/16+.01
     const ref=single(a,t),out=landscape(a,t)
     if(!ref&&!out)continue
     const left=read(ref),right=read(out)
     for(let i=0;i<left.length;i++)if(left[i]!==right[i])
      throw Error('Pixel mismatch '+[a.file,a.x,a.y,tick,i])
     pixels+=left.length
     count++
    }
   }
   // Zooming down to an already cached map must release old canvases.
   if(layers.size<=12)throw Error('Regional view evicted visible animation layers')
   const [area,state]=layers.entries().next().value
   if(landscape(area,200*frameMs/16)!==state.ctx.canvas||layers.size!==12)
    throw Error('Zoom failed to retain the active layer and release stale ones')
   return {count,pixels}
  })
  assert(result.count>0)
  console.log(result)
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
