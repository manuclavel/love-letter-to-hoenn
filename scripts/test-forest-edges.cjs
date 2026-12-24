// Run against the local map preview with Playwright and Chrome.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({reducedMotion:'reduce'})
  const url=(process.env.MAP_ORIGIN||'http://127.0.0.1:8767')+'/',errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  await p.route(url,async r=>{
   const res=await r.fetch()
   const hook='window.audit={regionLayers,sites,sourceMaps,surface,landscape,frameMs}'
   await r.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  await p.goto(url)
  await p.waitForFunction(()=>window.audit)
  const checks=await p.evaluate(()=>{
   const {regionLayers,sites,sourceMaps,surface,landscape,frameMs}=audit
   const maps=new Map(sourceMaps.map(a=>[a.file,a]))
   const hill=[...sites.values()].find(s=>s.alias==='TrainerHill').layer
   if(hill)throw Error('Trainer Hill must keep its Route 111 exterior')
   const layers=regionLayers.map(a=>surface.get(a)||a)
   const c=Object.assign(document.createElement('canvas'),{width:64,height:112}).getContext('2d',{willReadFrequently:true})
   const read=(w,h)=>new Uint32Array(c.getImageData(0,0,w,h).data.buffer)
   let checks=0
   function pixels(x,y,w,h,t){
    c.clearRect(0,0,w,h)
    for(const a of layers){
     if(a.x>=x+w||a.y>=y+h||a.x+a.w<=x||a.y+a.h<=y)continue
     c.drawImage((t!==null&&landscape(a,t))||a.img,a.x-x,a.y-y)
    }
    return read(w,h)
   }
   function match(x,y,file,u,v,w=16,h=16){
    c.clearRect(0,0,w,h)
    c.drawImage(maps.get(file).img,u*16,v*16,w,h,0,0,w,h)
    const expected=read(w,h)
    for(const t of [null,.5*frameMs,7.5*frameMs]){
     const actual=pixels(x*16,y*16,w,h,t)
     if(actual.some((n,i)=>n!==expected[i]))throw Error('Join mismatch '+[file,x,y,t])
    }
    checks++
   }
   // The top four pixels of each crown belong to the previous tile.
   // Compare only the leaf silhouette so grass and stone can vary.
   const leaves=[[12,0,3],[17,0,3],[11,1,10],[9,2,14],[8,3,16]]
   for(const [x,y,n] of [[54,140,4],[66,140,1],[523,52,1],[524,58,1],[490,60,2],
     [98,192,1],[100,200,1],[98,206,1],[98,216,1],[96,218,1],
     [40,224,2],[48,224,1],[84,224,2],[92,224,2],[44,226,2],[72,226,2],
     [80,226,2],[88,226,2],[50,228,11],[76,228,2]]){
    for(let i=0;i<n;i++)for(const [u,v,w] of leaves)
     match(x+2*i+u/16,y+(v-4)/16,'LittlerootTown',u/16,(284+v)/16,w,1)
   }
   // Exposed trunks must not retain fragments of another tree.
   for(const [x,y,n,v=1] of [[70,139,4],[84,139,8],[508,59,6],[498,61,5,12],
     [54,171,1,12],[46,173,1,12],[64,173,1,12],[181,126,1],[193,126,1],[172,133,1],[174,134,1],[193,136,1]]){
    for(let i=0;i<n;i++)match(x+2*i+.5,y+.75,'Route101',2.5,v+.75,16,4)
   }
   match(525,51,'Route101',11,0)
   match(288,-1,'Route103',51,5)
   match(283,-20,'Route103',63,5)
   match(463,149,'Route103',51,6)
   // Keep the tunnel thresholds while dropping fragments of outer floor.
   for(const [u,v] of [[4,11],[18,21],[29,17],[8,3],[4,6],[29,10]])match(85+u,99+v,'RusturfTunnel',u,v)
   for(const [x,y] of [[85,99],[99,106],[106,106],[110,106],[118,103]]){
    if(pixels(16*x,16*y,16,16,null).some(n=>(n>>8&255)>(n&255)))throw Error('Stray cave texture '+[x,y])
   }
   // The terrace must end exactly at the original store walls.
   const roof=sites.get(maps.get('LilycoveCity_DepartmentStoreRooftop'))
   for(let y=62*16;y<70*16;y++)for(let x=498*16;x<516*16;x++){
    if(roof.view.contains(x,y)&&(x<503*16||x>=512*16))throw Error('Roof overhang '+[x,y])
   }
   for(const x of [499,503,507,512])match(x,73.5,'LilycoveCity',x-480,3.5,64,16)
   match(506,62,'LilycoveCity_DepartmentStoreRooftop',9,0,32,32)
   match(507,76,'LilycoveCity',27,6)
   match(229,106,'Route111',29,106,64,96)
   return checks
  })
  assert.deepEqual(errors,[])
  console.log(checks,'forest and landmark samples passed in still and moving views.')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
