// Run with the local atlas server. Inspect the settled height field and
// compare finished 16px corners with Emerald's original donors.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({reducedMotion:'reduce'})
  const url='http://127.0.0.1:8767/'
  await page.route(url,async route=>{
   const res=await route.fetch()
   const body=(await res.text()).replace('</script>','window.atlasCheck={terrain,areas}</script>')
   await route.fulfill({response:res,body})
  })
  await page.route('**/southwest.js',async route=>{
   const res=await route.fetch(),code=await res.text(),hook='}while(changed)'
   assert.equal(code.split(hook).length,2)
   await route.fulfill({response:res,body:code.replace(hook,hook+'\n window.ridgeCheck={slopes,ridge,altitude}')})
  })
  await page.goto(url)
  await page.waitForFunction(()=>window.atlasCheck&&window.ridgeCheck)
  const result=await page.evaluate(()=>{
   const {slopes,ridge,altitude}=window.ridgeCheck
   const {terrain,areas}=window.atlasCheck
   // Two levels on one diagonal leave room for only half a turn.
   // Two missing diagonals require two different bends in one tile.
   let checked=0,corners=0
   for(const [x,y] of slopes){
    const z=altitude(x,y)
    if(!z)continue
    checked++
    let bends=0
    for(const dx of [-1,1])for(const dy of [-1,1]){
     const low=altitude(x+dx,y+dy)
     if(z-low>1&&ridge(x+dx,y+dy))throw Error('Missing diagonal tier at '+[x,y,dx,dy])
     if(low<z&&altitude(x+dx,y)>=z&&altitude(x,y+dy)>=z)bends++
    }
    if(bends>1&&[altitude(x-1,y),altitude(x+1,y),altitude(x,y-1),altitude(x,y+1)].every(h=>h>=z))
     throw Error('Two bends at '+[x,y])
    if(bends)corners++
   }
   const ctx=Object.assign(document.createElement('canvas'),{width:16,height:16}).getContext('2d',{willReadFrequently:true})
   const pixels=(img,x,y)=>{
    ctx.clearRect(0,0,16,16)
    ctx.drawImage(img,x*16,y*16,16,16,0,0,16,16)
    return new Uint32Array(ctx.getImageData(0,0,16,16).data.buffer)
   }
   let compared=0
   function check(x,y,route,u,v,rows=16){
    const chunk=terrain.find(a=>a.x<=x*16&&a.x+a.w>x*16&&a.y<=y*16&&a.y+a.h>y*16)
    const donor=areas.find(a=>a.file==='Route'+route)
    const actual=pixels(chunk.img,x-chunk.x/16,y-chunk.y/16)
    const expected=pixels(donor.img,u,v)
    if(!expected.subarray(0,rows*16).every((p,i)=>p===actual[i]))throw Error('Cliff corner mismatch at '+[x,y])
    compared++
   }
   // Route 111 has three parallel walls. Each must turn independently.
   for(let i=0;i<3;i++){
    check(240+i,16-i,110,4,61)
    check(240+i,20+i,103,46,0)
   }
   // The Safari Zone's seven fronts end in distinct rows. Check the
   // rock-backed turns and the grass-backed foot below the final one.
   for(const [x,y] of [[524,-17],[524,-8],[524,-5],[524,-2],[525,-1],[526,0]])check(x,y,103,47,0)
   check(524,1,103,41,0)
   for(let y=2;y<=7;y++)check(524,y,110,35,19)
   check(527,7,103,49,6,12) // Tree tips from row 8 cover the bottom 4px.
   // Olive rock has a separate palette. Check the return and the
   // exposed wall on both sides of the narrow wooded ravine.
   for(const [x,y,u,v] of [[87,58,0,22],[88,58,0,25],[89,58,16,46],
    [89,66,1,41],[90,66,2,41],[91,66,16,46]])check(x,y,114,u,v)
   // The two western Rusturf walls, its eastern wall, the forest on
   // Route 119 and the two turns where Route 131 descends to shore.
   check(81,119,110,35,19)
   check(82,119,103,38,0)
   check(133,119,110,37,21)
   for(const y of [30,34,41])check(320,y,110,35,18)
   check(320,33,103,47,0)
   check(506,259,103,47,0)
   check(507,259,110,4,61)
   return {checked,corners,compared}
  })
  assert(result.checked>10000&&result.corners>0)
  console.log(result)
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
