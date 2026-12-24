// Check the exact fill coverage, including the transparent areas of chunks.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:1200,height:800}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  // A clipped source rectangle can leave a partly painted tree even
  // if the ground underneath was already opaque.
  await page.addInitScript(()=>{
   const {drawImage}=CanvasRenderingContext2D.prototype
   CanvasRenderingContext2D.prototype.drawImage=function(src,...args){
    if(args.length===8&&src instanceof HTMLImageElement){
     const [x,y,w,h]=args
     if(x<0||y<0||x+w>src.naturalWidth||y+h>src.naturalHeight)throw Error('Clipped donor '+[src.src,x,y,w,h])
    }
    return drawImage.call(this,src,...args)
   }
  })
  await page.route('http://127.0.0.1:8767/',async route=>{
   const res=await route.fetch()
   await route.fulfill({response:res,body:(await res.text()).replace('</script>',
    'window.audit={terrain,world,areas,surface,landscape,ocean,island,hit,canvas,view:(u,v,s)=>{x=W/2-u*16*s;y=H/2-v*16*s;z=s;draw()},focus:(u,v)=>{animation=null;x=W/2-u*16;y=H/2-v*16;z=1;render();return hit(W/2,H/2)}}</script>')})
  })
  await page.goto('http://127.0.0.1:8767/')
  await page.waitForFunction(()=>window.audit)
  const result=await page.evaluate(()=>{
   const {world,terrain,landscape,focus}=window.audit
   const north=-40,west=-12,width=824,height=416-north
   const covered=new Uint8Array(width*height)
   const outside=new Uint8Array(covered.length)
   // Outside these coastlines the viewport pattern supplies open sea.
   for(let y=north;y<416;y++)for(let x=west;x<812;x++){
    if(x>=0&&x<800||x>=-2&&x<0&&y>=36&&y<41||
       x<0&&y>=140&&y<240||x>=800&&y>=160&&y<260)continue
    outside[(y-north)*width+x-west]=1
   }
   function cover(x,y){
    const i=(y-north)*width+x-west
    if(!Number.isInteger(x)||!Number.isInteger(y)||x<west||x>=812||y<north||y>=416||outside[i])
     throw Error('Unexpected terrain '+[x,y])
    covered[i]++
   }
   for(const a of world.areas){
    for(let y=a.y/16;y<(a.y+a.h)/16;y++)for(let x=a.x/16;x<(a.x+a.w)/16;x++)cover(x,y)
   }
   let count=0,partial=0,patches=0
   for(const a of terrain){
    const data=a.img.getContext('2d').getImageData(0,0,a.w,a.h).data
    for(let y=0;y<a.h;y+=16)for(let x=0;x<a.w;x+=16){
     let n=0
     for(let v=y;v<y+16;v++)for(let u=x;u<x+16;u++)if(data[(v*a.w+u)*4+3])n++
     if(n&&n!==256)partial++
     if(n){cover((a.x+x)/16,(a.y+y)/16);count++}
    }
    for(const xy of Object.values(a.patches))for(let i=0;i<xy.length;i+=2){
     const x=xy[i],y=xy[i+1]
     if(x<0||x>=a.w||y<0||y>=a.h||!data[(y*a.w+x)*4+3])throw Error('Patch outside fill '+[a.x,a.y,x,y])
     patches++
    }
   }
   const frontier=world.areas[focus(607,351)]?.file
   const safari=world.areas[focus(476,53)]?.file
   // Check both halves of Faraway Island, including the forest north of row zero.
   const islands=[[749,69],[612,27],[612,-10],[759,315],[357,369],[528,239]]
    .map(([x,y])=>window.audit.areas[focus(x,y)]?.file)
   return {frontier,safari,islands,count,partial,patches,holes:covered.filter((n,i)=>!n&&!outside[i]).length,overlap:covered.filter(n=>n>1).length}
  })
  console.log(result)
  assert.deepEqual(result.islands,['BirthIsland_Exterior','FarawayIsland_Entrance','FarawayIsland_Interior','NavelRock_Exterior','SouthernIsland-1','SkyPillar(Exterior)'])
  assert.equal(result.safari,'SafariZone')
  assert.equal(result.frontier,'BattleFrontier')
  assert.equal(result.partial+result.holes+result.overlap,0)
  const checks=await page.evaluate(async()=>{
   const {world,terrain,landscape,ocean,island}=window.audit
   const {groups,locations,stillOcean}=await (await fetch('/animations/tiles.json')).json()
   const areas=new Map([...world.areas,...world.extra,island].map(a=>[a.file,a]))
   const [fx,fy]=areas.get('FarawayIsland_Entrance').position
   let native=0,sea=0
   function validate(a,by){
    const used=new Set()
    for(const [id,xy] of Object.entries(by)){
     if(!groups[id]||xy.length%2)throw Error('Invalid animation group '+id)
     for(let i=0;i<xy.length;i+=2){
      const x=xy[i],y=xy[i+1],key=y*a.w+x
      if(x%8||y%8||x<0||y<0||x+8>a.w||y+8>a.h||used.has(key))
       throw Error('Clipped or duplicate patch '+[a.file||[a.x,a.y],x,y])
      used.add(key)
     }
    }
    return used.size
   }
   for(const [file,by] of Object.entries(locations))native+=validate(areas.get(file),by)
   for(const a of terrain)validate(a,a.patches)
   // These seams use water from three different tilesets. Compare each
   // generated section to its donor in both still and moving views.
   const samples=[
    // The last source row south of Verdanturf and Route 117 contains
    // both plain and grass-backed crowns. All 80 continue on row 160.
    ...Array.from({length:80},(_,i)=>[120+i,160,'Route103',51,6]),
    // Step between complete crowns at Verdanturf, the Safari boundary
    // and the broadleaf island south of Route 108.
    [120,162,'Route101',2,11],[121,162,'Route101',3,11],
    [400,60,'Route101',2,11],[401,60,'Route101',3,11],
    [148,394,'Route101',2,11],[149,394,'Route101',3,11],
    [462,152,'Route103',63,5],[463,152,'Route103',63,5],
    // Exposed walls and rear rims facing the native forest.
    [48,104,'Route114',0,23],[204,-1,'Route110',36,18],
    [320,42,'Route110',35,19],[322,45,'Route110',35,19],
    [279,89,'Route103',49,5],[359,90,'Route103',49,5],
    [367,101,'Route110',36,18],[510,258,'Route103',63,5],
    // Check where the forest starts, continues or ends beside a route.
    [140,139,'Route103',51,5],[155,139,'Route103',51,6],[240,139,'Route103',51,6],
    [297,160,'Route103',51,5],[305,160,'Route103',63,5],[354,139,'Route103',51,5],
    [365,160,'Route103',63,5],[329,20,'Route103',51,6],[357,20,'Route103',63,5],
    [360,100,'Route120',0,94],[158,59,'Route112',1,26],[154,52,'Route112',9,10],
    [182,80,'Route103',63,5],[275,116,'Route103',51,5],[-4,211,'Route104',0,31],
    [fx+5,fy-5,'FarawayIsland_Interior',3,21],[fx+21,fy-5,'FarawayIsland_Entrance',9,1],
    // The stepped bank south of Route 103 and the small island to the
    // southwest. Check both wall orientations, rear rims and front bends.
    [144,246,'Route118',5.5,0,16,8],[93.5,308,'Route118',29,0,16,8],
    [144,247.5,'MossdeepCity',46,7,8,8],[144.5,247.5,'MossdeepCity',72.5,8,8,8],
    [95,307.5,'MossdeepCity',52,4,2],[46,268,'Route119',15,1],
    [144,244,'Route118',19.5,2.5,8,8],[165.5,244,'Route118',31,2.5,8,8],
    [93.5,312,'Route118',29,2.5,8,8],[94,312,'Route118',30,2.5,8],
    [100,312,'Route118',20.5,2.5,8,8],
    // Day Care ridge. Check the opposing bends on the narrow spur,
    // the two rear turns and the joins with Routes 112 and 111.
    [154,95,'Route103',41,0],[155,95,'Route103',46,0],
    [190,96,'Route110',35,20],[145,122,'Route110',4,61],
    [183,80,'Route110',35,20],[199,95,'Route103',39,0],
    [199,101,'Route110',35,21],[199,125,'Route103',40,0],
    [199,128,'Route103',74,0],[199,130,'Route103',58,4],
    // The olive cliffs have their own four bends and straight front face.
    [84,54,'Route114',36,27],[87,58,'Route114',0,22],
    [84,61,'Route114',31,51],[89,66,'Route114',1,41],[83,61,'Route114',4,44],
    // South of Fallarbor, paired ash roots meet the hollow between
    // Route 114's two upper ledges and Mt. Chimney's western rim.
    [85,28,'Route113',20,1],[86,28,'Route113',19,1],[88,29,'Route113',21,5],
    [89,31,'Route113',43,2],[80,28,'Route114',0,25],[80,35,'Route114',0,22],
    [83,40,'Route114',1,41],[80,46,'Route114',0,26],[81,54,'Route114',0,22],
    // Fallarbor's plateau, the western return above Route 114's river,
    // the two red cliff ends and Route 113's transition to pale ash.
    [46,-2,'Route114',0,0],[64,-1,'Route114',22,0],
    [25,12,'Route114',18,1],[28,12,'Route114',18,1],
    [39,12,'Route114',18,1],[39,15,'Route114',22,0],
    [27,11,'Route114',4,7],[36,9,'Route114',4,8],
    [59,-3,'Route114',17,0],[60,-1,'Route114',19,0],
    [108,-6,'Route114',18,1],[114,-1,'Route114',19,0],
    [126,-10,'Route113',55,3],[127,-7,'Route113',48,4],
    [70,-12,'Route109',27,28,8],
    // Both branches leave the same lake. Check the inlet, cliff ends
    // and banks where they cross the northern Route 119 boundary.
    [293,-34,'Route109',27,28,8],[274,-16,'Route118',24,3],
    [294,-22,'Route114',1,17],[274,-5,'Route119',16,0],
    // Check both corners of the crest and the banks at the landing.
    [290,-25,'Route119',16,31],[288,-24,'Route119',16,31],
    [282,-15,'Route119',17,30],[290,-15,'Route119',19,30],
    [281,-7,'Route119',15,0],[291,-7,'Route119',18,0],
    [281,-6,'Route119',15,1],[291,-6,'Route119',18,14],
    // The inside and outside corners must sit directly below the lake wall.
    [297,-21,'Route119',19,30],[296,-20,'Route119',16,0],
    [297,-20,'Route119',19,31],[298,-20,'Route119',20,31],
    [297,-19,'Route119',16,0],[298,-19,'Route119',19,30],
    [292,-18,'Route119',34,59],[293,-18,'Route119',7,16],[294,-18,'Route119',16,21],
    // The beach curves below the entire sand-backed foot, not through it.
    [272.5,-6.5,'Route109',30,35,8,8],[276,-7,'Route109',24.5,32],
    [277,-7,'Route118',28,4],[277,-6,'Route118',28,5],[278,-6,'Route119',13,1],
    [276,-5,'Route109',26.5,35,8],[277.5,-5,'Route109',30,35,8,8],
    // The other foot ends on grass. Trace the low rim around the pool.
    [292,-6,'Route119',13,1],[293,-6,'Route119',15,22],
    [292,-5,'Route119',34,59],[293,-5,'Route119',7,16],[292,-4,'Route119',19,30],
    [287,-3,'Route119',34,59],[288,-3,'Route119',7,16],
    [276,-3,'Route119',17,21],[276,-2,'Route119',7,16],
    [295,-14,'Route119',7,13],[298,-14,'Route109',2,13],
    [295,-13,'Route119',15,0],[298,-13,'Route119',18,0],
    [295,-1,'Route119',15,0],[298,-1,'Route119',18,0],
    [296,-9,'Route119',16,0],[296,-1,'Route119',16,0],[275,112,'Route119',16,0],
    [270,117,'Route119',16,0],[38,17,'Route114',0,17],[528,44,'SafariZone',113,64],
    // The full west wall must close on sand before the surf turns.
    // The east bank, both bends and Route 118's join are half a tile off-grid.
    [264.5,119,'Route119',12,1],[267,119,'Route119',13,103],[268,119,'Route119',14,102],
    [264,120,'Route118',20,2],[268,121.5,'Route118',22,3,8,8],[272,119,'Route109',26.5,28],
    [272,122,'Route109',24.5,32],[274,122,'Route118',29,0],[260,137,'Route109',29,28,8],
    [260,137.5,'Route109',29,29,8,8],[260.5,137.5,'Route109',29,28,8],
    [261,138.5,'Route109',29,29,8,8],[261.5,138.5,'Route109',29,28,8],
    [258,138,'Route103',51,5],[269.5,138,'MossdeepCity',72.5,8,8,8],
    [146,244,'Route103',26,4,8],[163,244,'Route103',37,2,8],[158,211.5,'MossdeepCity',52,4,8,8],
    [199,218.5,'MossdeepCity',72.5,8,8,8],[532.5,46,'Route109',27,28,8,8],
    // Route 120 lake slopes need the matching foot on both banks.
    [380,103,'Route120',20,20],[380,104,'Route120',20,21],
    [390,103,'Route120',18,20],[390,104,'Route120',18,21],
    // Route 113's ash shelf ends at the beach, with a matching crown
    // across the route boundary and a side ledge before Route 111.
    [148,-22,'Route113',21,5],[149,-18,'Route113',17,0],[150,-18,'Route113',18,0],
    [147,-13,'Route113',43,2],[137,-11,'Route113',87,0],[157,-1,'Route113',16,0],
    [197,-6,'Route113',51,8],[199,-1,'Route113',55,3],
    [202,-6,'Route110',35,18],[77,107,'Route110',33,24],
    [88,72,'Route114',23,39],[410,-27,'Route110',35,18],
    [fx+1,fy-1,'Route103',38,0],[fx+32,fy-1,'Route103',79,0],
    [fx+34,fy+31,'FarawayIsland_Entrance',33,31],
    // The outer wall, lower turn and submerged rim must stay connected.
    [fx+37,fy+31,'Route125',56,1],[fx+37,fy+32,'Route103',79,0],
    [fx+37,fy+40,'Route103',47,0],[fx+38,fy+41,'FarawayIsland_Entrance',33,20],
    ...Array.from({length:4},(_,i)=>[fx+34+i,fy+41,'FarawayIsland_Entrance',30,20]),
    // Lavaridge's stepped face and the rear rim below it.
    [139,81,'JaggedPass',3,2],[144,80,'JaggedPass',22,2],[158,80,'JaggedPass',5,2],
    [166,81,'JaggedPass',24,2],[176,80,'JaggedPass',24,2],[150,82,'Route110',36,18],
    // Right halves on the east edge of Route 115.
    ...Array.from({length:17},(_,i)=>[40,91+i,'Route115',38,51+i]),
    [40,108,'Route101',7,1],
    [761,178,'Route110',34,21],[792,175,'Route110',37,21],
    [532,43,'Route109',29.5,35,8],[533,46,'Route109',28.5,28],
    [264,139,'Route118',23,0],[533,259,'Route131',25,0],
    [533,258,'Route131',24,0],[537,257,'Route131',51,13],[521,259,'Route131',54,11],
    [544,323,'BattleFrontier',0,0],[625,323,'Route105',8,0],
    [80,352,'Route106',79,12],[fx+6,fy-1,'Route103',51,6],
    // No surf on the palm border behind Dewford's Pokémon Center.
    [59,360,'DewfordTown',0,0],[59,361,'DewfordTown',0,0],[59,362,'DewfordTown',0,0],
    [51,366,'DewfordTown',0,3],[59,369,'DewfordTown',0,0],[59,379,'DewfordTown',0,2],
    // Continue the grove to Granite Cave with sand between the palms.
    [42,366,'DewfordTown',0,3],[41,365,'DewfordTown',0,0],[44,372,'DewfordTown',0,0],
    [48,372,'DewfordTown',0,2],[49,373,'DewfordTown',0,2],
    // Match both tiers at Route 106's cut edge and the sand below Granite Cave.
    [27,360,'Route106',27,19],[27,361,'Route106',27,19],[28,360,'Route106',28,19],
    [27,362,'Route104',4,40],[28,363,'Route104',4,40],[29.5,364,'Route118',29,0,16,8],
    [37,360,'Route106',38,18],[36,361,'Route106',38,18],[35,362,'Route106',46,16],
    [39,360,'Route106',50,13],
    // The ledge joins Granite Cave one tile west, with sand beside the corner.
    [39,363,'Route106',50,16],[40,363,'Route106',51,16],[40,364,'Route106',51,17],
    [39,364,'Route118',5.5,0,16,8],[39,371,'Route118',5.5,0,16,8],[40,371,'Route109',27,32],
    [378,100,'Route120',11,13],
    // Four independent inside-corner foam animations on the southwest coast.
    [145.5,248,'Route109',29,29,8,8],[166,251.5,'Route109',26.5,34,8,8],
    [145.5,253.5,'Route109',30,34,8,8],[172,266,'Route109',26.5,29,8,8],
    // The Rustboro rim has water on the outside, sand at the foot and
    // continuous rock on the inside, including consecutive turns.
    [-9,201,'Route109',2,13],[-10,203,'Route109',26,28],[-9,204,'Route104',4,39],
    [-8,206,'Route104',4,38],[-9,206,'Route104',4,40],[-1,219,'Route104',0,39],
    [271,109,'Route103',51,5],[524,27,'SafariZone',118,47,8],[526,27,'MossdeepCity',72.5,8,8,8],
    [533,42.5,'Route109',29.5,35,8],[409,139,'Route103',51,5],[82,380,'Route106',78,14],
    [794,177,'Route110',37,21],[795,178,'Route110',37,21],[796,179,'Route110',37,21],
    [797,179,'Route110',4,61],[798,179,'Route110',37,21],[799,178,'Route109',28.5,28,8],[799.5,178.5,'Route109',29,28.5,8,8],
    [759,219,'Route118',30,2.5,8],[466,300,'Route109',26.5,28,8],
    // Match animated shoreline corners where the beach crosses a map edge.
    [-2,40,'Route109',26.5,35,8],[-1,40,'Route109',27.5,35,8],
    [199.5,162.5,'Route118',29,0,16,8],[199,163.5,'Route109',27,35,8,8],
    [88,380,'Route109',33,31],[88,381.5,'Route109',30,35,8,8],
    [415.5,139.5,'Route109',30,35,8,8],[158,211,'Route109',24.5,32,8],
    [513,258,'Route119',17,30],[513,259,'Route119',16,21],[514,259,'Route119',7,16,2],[514,259.125,'Route119',0,35.125,14],
    [516,69,'Route119',0,35],[517,69,'Route119',1,35],[518,69,'Route118',30,3],
    // Lilycove's outer reef, cap and inner columns.
    [548,65,'Route128',22,4],[549,66,'Route128',24,5],[547,69,'Route128',13,1],
    [553,69,'Route128',15,0],[554,69,'Route128',27,6],[559,69,'Route128',28,4]
   ]
   // The north fall keeps Ever Grande's outside edges, lip and spray.
   // Verify every tile from the crest through the landing in each phase.
   for(let j=0;j<10;j++)for(let i=0;i<9;i++){
    const u=15+i+(j<8&&i>=5?3:0)
    const v=60+j+Number(j>=2)
    samples.push([282+i,-14+j,'EverGrandeCity',u,v])
   }
   // Check both halves of each tree beside the revised ledges and riverbank.
   for(const [x,y] of [[23,6],[22,9],[24,9],[23,13],[25,14],[27,-5],[34,-11],[36,-11],[38,-12],[40,-12],[42,-13],[45,-13],[29,-2],[31,2],[27,5],[30,5],[33,6]]){
    for(let i=0;i<2;i++)samples.push([x+i,y,'Route113',i,14],[x+i,y+1,'Route114',6+i,1])
   }
   // The staggered grove straddles the original Route 114 boundary.
   // Each row records crown, interior and trunk halves on the upper shelf.
   const groveRows=[' CI',' TI',' CI','CII','TII',' TI','  T']
   for(const [y,row] of groveRows.entries())for(const [i,part] of [...row].entries()){
    const x=37+i
    if(part==='C')samples.push([x,y,'Route113',0,14])
    if(part==='T')samples.push([x,y,'Route114',6,1])
    if(part==='I')samples.push([x,y,'Route114',x&1,y&1])
   }
   // Keep one clear tile between successive rear ledges, including turns.
   const {ridgeHeight}=await import('/southwest.js')
   for(let x=21;x<40;x++)for(let y=-10;y<=12;y++){
    if(ridgeHeight(x,y)-ridgeHeight(x-2,y-2)>1)
     throw Error('Crossing Route 114 ledges at '+[x,y])
   }
   // All five shelves end at the same valley floor.
   for(const [x,rise] of [[25,1],[28,2],[32,3],[35,4],[39,5]]){
    samples.push([x,12-rise,'Route114',17,0])
    for(let y=13-rise;y<=12;y++)samples.push([x,y,'Route114',18,1])
   }
   // The river meets the unchanged western edge of Route 114,
   // then widens into the same flat water as the receiving bay.
   for(let x=36;x<40;x++)samples.push([x,16,'Route114',0,16],[x,17,'Route114',0,17])
   for(let y=26;y<=27;y++)for(let x=16;x<=25;x++)samples.push([x,y,'Route114',0,17])
   for(let x=460;x<=463;x++){
    samples.push([x,146,'Route123',139,6],[x,147,'Route103',51,6],[x,148,'Route103',51,6])
   }
   const ctx=Object.assign(document.createElement('canvas'),{width:16,height:16}).getContext('2d',{willReadFrequently:true})
   function pixels(a,x,y,time,h=16,w=16){
    ctx.clearRect(0,0,16,16)
    ctx.drawImage((time!==null&&landscape(a,time))||a.img,x*16,y*16,16,16,0,0,16,16)
    return new Uint32Array(ctx.getImageData(0,0,w,h).data.buffer)
   }
   const same=(a,b)=>a.every((v,i)=>v===b[i])
   const still=pixels(ocean,0,0,null)
   for(const [file,xy] of Object.entries(stillOcean)){
    for(let i=0;i<xy.length;i+=2){
     if(!same(still,pixels(areas.get(file),xy[i]/16,xy[i+1]/16,null)))throw Error('Paused wave mismatch '+[file,xy[i],xy[i+1]])
     sea++
    }
   }
   function terrainPixels(x,y,time,height,width){
    const a=terrain.find(a=>a.x<=x*16&&x*16<a.x+a.w&&a.y<=y*16&&y*16<a.y+a.h)
    return pixels(a,x-a.x/16,y-a.y/16,time,height,width)
   }
   const route114=areas.get('Route114')
   for(let x=0;x<3;x++){
    if(!same(pixels(window.audit.surface.get(route114),x,15,null),pixels(route114,7,15,null)))
     throw Error('Route 114 riverbank seam at '+x)
   }
   for(const [x,y] of [[30,2],[32,5],[34,2],[36,2]]){
    if(terrainPixels(x,y,null,16,16).some(p=>(p&0xffffff)===0x80c8d8))
     throw Error('Sand on inland ash ledge '+[x,y])
   }
   // The pixels shared by an isolated and a stacked crown are the
   // leaves. Their background may be grass, another tree or a cliff.
   const single=pixels(areas.get('LittlerootTown'),.5,17.75,null,4)
   const stacked=pixels(areas.get('Route101'),.5,1.75,null,4)
   function checkTip(x,y,time){
    // A native edge may own one half and a generated chunk the other.
    for(const side of [0,1]){
     const u=x+.5+side*.5,v=y-.25
     const a=world.areas.find(r=>u*16>=r.x&&u*16<r.x+r.w&&v*16>=r.y&&v*16<r.y+r.h)
     const actual=a?pixels(window.audit.surface.get(a)||a,u-a.x/16,v-a.y/16,time,4,8):terrainPixels(u,v,time,4,8)
     for(let i=0;i<actual.length;i++){
      const j=(i>>3)*16+side*8+i%8
      if(single[j]===stacked[j]&&actual[i]!==single[j])throw Error('Clipped treetop '+[x,y,side,time])
     }
    }
   }
   // The dry cap has the same pixels as Route 106 only in the still atlas.
   const dry=pixels(areas.get('Route106'),40.5,12,null,8,8)
   const {frameMs}=await import('/motion.js')
   for(const time of [null,...Array.from({length:8},(_,i)=>(i+.5)*frameMs)]){
    for(const [x,y] of [[93.5,307.5],[172.5,265.5],[269,138]]){
     if(!same(terrainPixels(x,y,time,8,8),dry))throw Error('Surf on dry rock '+[x,y,time])
    }
    // Both halves of the diagonal must keep their Fallarbor stone as the surf moves.
    for(const [x,y] of [[21,-3],[34,-12]]){
     const bank=terrainPixels(x,y,time,16,16)
     const stone=pixels(route114,4,25+6/16,null)
     for(let j=0;j<16;j++)for(let i=0;i<16;i++){
      if(i+j>=15&&i+j<23&&bank[16*j+i]!==stone[16*j+i])
       throw Error('Broken rock strip '+[x,y,i,j,time])
     }
    }
    for(const [x,y,n] of [[120,162,1],[400,60,1],[146,394,3],[70,240,25],[120,220,13],[40,120,20],[406,80,10],
       [427,80,4],[440,80,1],[446,80,17],[404,-20,2],[482,70,1],[514,70,1],
       [-4,210,2],[40,260,15],[38,120,1],[102,140,9],[490,60,2],[523,10,1],
       [39,91,1],[40,110,1],[499,71,2],[512,71,1]]){
     for(let i=0;i<n;i++)checkTip(x+2*i,y,time)
    }
    // Where two source maps touch, check the regional copies as well.
    for(const [file,x,y,n,u,v,from=file] of [
       ['Route112',0,1,1,20,1,'Route113'],['Route112',1,2,1,20,1,'Route113'],
       ['Route112',2,2,1,19,1,'Route113'],['Route112',1,3,2,35,10],
       ['Route112',14,0,1,19,1,'Route113'],['Route112',15,0,25,35,10],
       ['EverGrandeCity',0,49,1,0,42],['EverGrandeCity',1,49,1,1,42],
       ['EverGrandeCity',0,50,1,0,52],['EverGrandeCity',1,50,1,1,52],
       ['EverGrandeCity',0,51,1,0,52],
       ['LilycoveCity',36,0,1,0,36,'Route119'],['LilycoveCity',37,0,1,1,36,'Route119'],
       ['LilycoveCity',38,0,1,15,0,'Route119'],['LilycoveCity',36,1,1,24,27,'Route119'],
       ['LilycoveCity',37,1,1,13,1,'Route119'],['LilycoveCity',38,1,1,15,1,'Route119'],
       ['EverGrandeCity',37,1,2,39,0],['VerdanturfTown',0,1,1,35,19,'Route110'],
       ['MauvilleCity',37,0,3,22,0],
       ['Route112',0,4,9,9,4],['Route112',16,5,5,9,4],
       ['SafariZone',119,21,1,6,0],['SafariZone',119,22,1,11,0,'Route101'],
       ['LilycoveCity',4,0,4,11,0,'Route101'],['LilycoveCity',15,0,4,11,0,'Route101'],
       ['MossdeepCity',2,0,1,2,4],['MossdeepCity',3,0,1,3,4],
       ['Route119',0,139,1,12,0],['Route112',0,45,6,35,10],['Route112',8,45,1,35,10]]){
     const source=areas.get(file),region=window.audit.surface.get(source)
     const donor=pixels(areas.get(from),u,v,time)
     for(let i=0;i<n;i++)if(!same(pixels(region,x+i,y,time),donor))
      throw Error('Map seam mismatch '+[file,x+i,y,time])
    }
    for(const [x,y,file,u,v,height,width] of samples){
     const actual=terrainPixels(x,y,time,height,width)
     const expected=pixels(areas.get(file),u,v,time,height,width)
     if(!same(actual,expected))throw Error('Seam mismatch '+[x,y,file,time])
    }
    // The former forest, landing, reef, Navel Rock and Birth Island are open water.
    for(const [x,y] of [[298,333],[300,373],[321,381],[408,379],[729,4]]){
     if(!same(terrainPixels(x,y,time),pixels(ocean,0,0,time)))throw Error('Leftover island terrain '+[x,y,time])
    }
    // Above Fallarbor, the same rear rim meets dusty soil.
    const rim=terrainPixels(70,-10.5,time,8,8)
    const lip=pixels(areas.get('MossdeepCity'),52,4,time,2,8)
    const ash=pixels(areas.get('Route114'),22,0,time,8,8)
    if(!rim.every((v,i)=>v===(i<lip.length?lip[i]:ash[i])))throw Error('Fallarbor rim mismatch at '+time)
    const northRim=terrainPixels(149,-22.5,time,8,8)
    const dust=pixels(areas.get('Route113'),21,5,time,8,8)
    if(!northRim.every((v,i)=>v===(i<lip.length?lip[i]:dust[i])))throw Error('Route 113 ash rim mismatch at '+time)
    // The east cap at the Route 103 bend keeps every rock pixel of
    // Route 118's grass-backed cap and replaces only the green ground.
    const cap=terrainPixels(145,247.5,time,8,8)
    const rock=pixels(areas.get('Route118'),5.5,9,time,8,8)
    const sand=pixels(areas.get('Route118'),21.5,0,time,8,8)
    const rgba=new Uint8Array(rock.buffer)
    if(!cap.every((v,i)=>v===(rgba[4*i+1]>rgba[4*i]?sand[i]:rock[i])))throw Error('East ledge cap mismatch at '+time)
    if(!same(pixels(ocean,0,0,time),pixels(areas.get('BattleFrontier'),0,0,time)))throw Error('Ocean margin mismatch at '+time)
   }
   // Include the ocean outside the finite atlas at non-integer zoom.
   const {view,canvas}=window.audit
   for(const [x,y,z] of [[0,170,.71],[800,180,1.25],[765,67,1],[310,-29,.42],[404,400,.33]]){
    view(x,y,z)
    const rgba=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
    for(let i=3;i<rgba.length;i+=4)if(rgba[i]<255)throw Error('Transparent viewport pixel '+[x,y,z,i])
   }
   return {native,sea,samples:samples.length,layouts:Object.keys(locations).length}
  })
  console.log(checks)
  assert(checks.native>0&&checks.sea>0)
  await page.evaluate(()=>location.hash='SafariZone')
  await page.waitForFunction(()=>document.querySelector('#track').textContent==='Safari Zone',null,{timeout:4000})
  assert.equal(await page.locator('#inspect').isDisabled(),false)
  assert.equal(await page.evaluate(()=>window.audit.world.areas.find(a=>a.file==='SafariZone').key),'2-05')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
