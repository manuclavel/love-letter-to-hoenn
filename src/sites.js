import {patchIndex,scriptedDoors} from '/motion.js'

// Only Rusturf Tunnel and the rooftops have regional artwork.
const low='ShoalCave_LowTideEntranceRoom',high='ShoalCave_HighTideEntranceRoom'
const upper='ArtisanCave_1F',lower='ArtisanCave_B1F'
const sites={
 RusturfTunnel:{x:85,y:99,doors:[[87,128],[105,130],[128,141]],fixed:true,
  // The cut follows the walls and the three thresholds. Skip the
  // decorative rocks on the unused floor outside the tunnel.
  boxes:[[2,0,10,12],[8,2,28,7],[27,1,32,8],[31,5,33,8],
   [27,6,35,11],[20,11,34,14],[20,14,33,18],[16,13,23,18],[16,18,22,22]]},
 LilycoveCity_DepartmentStoreRooftop:{x:503,y:62,w:144,h:128,doors:[[507,76]],fixed:true,alias:'LilycoveRooftop',roof:true},
 TrainerHill_Roof:{x:219,y:96,doors:[[231,113]],alias:'TrainerHill',roof:true},

}

// The same directional rock faces as the coastal ranges, including the
// four concave corners. Remove turf only from the outward facing tiles.
const faces=[
 ['Route110',35,18],['Route110',36,18],['Route110',38,18],
 ['Route110',35,19],['Route103',39,0],['Route103',49,5],
 ['Route110',33,24],['Route103',58,4],['Route103',49,6],
 ['Route110',35,20],['Route110',4,61],['Route103',41,0],['Route103',46,0]
]
function canvas(w,h){
 return Object.assign(document.createElement('canvas'),{width:w,height:h})
}
function cliffs(maps){
 const img=canvas(16*faces.length,16),g=img.getContext('2d')
 faces.forEach(([file,x,y],i)=>g.drawImage(maps.get(file).img,x*16,y*16,16,16,i*16,0,16,16))
 const pixels=g.getImageData(0,0,img.width,16),d=pixels.data
 for(let i=0;i<d.length;i+=4)if(d[i+1]>d[i])d[i+3]=0
 g.putImageData(pixels,0,0)
 return img
}
function cave(g,area,s,rock){
 const w=area.w/16,h=area.h/16,boxes=s.boxes
 const inside=(x,y)=>boxes.some(([l,t,r,b])=>x>=l&&x<r&&y>=t&&y<b)
 // Step two courses out from the source walls. Offset the two courses
 // at the corners, keeping turns at least two metatiles wide.
 const shelf=(x,y)=>boxes.some(([l,t,r,b])=>{
  const dx=Math.max(l-x,x-r+1,0),dy=Math.max(t-y,y-b+1,0)
  return dx<=2&&dy<=2&&dx+dy<=2
 })
 for(let y=-2;y<h+2;y++)for(let x=-2;x<w+2;x++){
  if(!shelf(x,y))continue
  if(inside(x,y)){
   g.drawImage(area.img,x*16,y*16,16,16,x*16,y*16,16,16)
   continue
  }
  const i=!shelf(x-1,y)?0:!shelf(x+1,y)?2:1
  const j=!shelf(x,y-1)?0:!shelf(x,y+1)?2:1
  let k=j*3+i
  if(k===4)k=!shelf(x-1,y-1)?9:!shelf(x+1,y-1)?10:!shelf(x-1,y+1)?11:!shelf(x+1,y+1)?12:4
  g.drawImage(rock,k*16,0,16,16,x*16,y*16,16,16)
 }
 return inside
}
function building(g,area,s,actor){
 if(s.alias==='LilycoveRooftop'){
  // The field map is twice the width of the store. Assemble a nine-tile
  // terrace from whole pieces at native scale, ending at the city seam.
  const part=(u,v,w,h,x,y)=>g.drawImage(area.img,u,v,w,h,x,y,w,h)
  part(0,8,80,120,0,8)       // west railing and planters
  part(48,64,32,32,16,64)    // open floor in place of the second planter
  part(48,8,32,120,80,8)
  part(48,8,16,120,112,8)
  part(240,8,16,24,128,8)    // northeast corner
  part(272,64,16,32,128,32)  // straight railing without the original jog
  part(272,64,16,64,128,64)
  part(144,0,32,32,48,0)     // vending machines
  part(192,16,48,48,80,16)   // stairwell
  part(80,80,32,16,32,80)    // bench
  // Shift the actor origin two tiles west so the original walker keeps
  // its 7,5 movement key and patrols columns 5 and 6 on the terrace.
  actor.x-=32
  const columns={6:2,4:3,7:5,15:7}
  actor.objects=area.objects.map(o=>({...o,x:columns[o.x]+2}))
 }else{
  g.drawImage(area.img,0,0)
  // Preserve the lookout, railings and Trainer Hill's central tower.
  for(const x of [0,288])g.clearRect(x,0,112,40)
  // The screen ends halfway up this roof. Follow the slopes already
  // present in the two top corners, continuing them above the frame.
  for(let y=-24;y<40;y++){
   const left=Math.max(112,151-y)
   if(y<0)g.drawImage(area.img,left,0,400-2*left,1,left,y,400-2*left,1)
   else for(const x of [112,400-left])g.clearRect(x,y,left-112,1)
   for(const x of [left,397-left])g.drawImage(area.img,112,0,3,1,x,y,3,1)
  }
  g.drawImage(area.img,0,160,50,5,175,-24,50,5)
  for(const x of [0,304])g.clearRect(x,184,96,72)
  for(const x of [0,56,288,344])g.drawImage(area.img,0,160,56,8,x,40,56,8)
  // Close the balcony ends with the original rows of fence posts.
  for(const x of [0,384]){
   // Replace the two outboard lamps all the way to their shadows.
   g.drawImage(area.img,64,96,16,32,x,96,16,32)
   g.drawImage(area.img,99,60,10,97,x===0?0:390,60,10,97)
  }
  // The lower edge meets the rock above the Route 111 doorway.
  for(const x of [96,176,256]){
   const w=Math.min(80,304-x)
   g.drawImage(area.img,0,168,w,16,x,240,w,16)
  }
 }
 return ()=>true
}
export function fieldSites(areas){
 const maps=new Map(areas.map(a=>[a.file,a])),rock=cliffs(maps)
 const byArea=new Map(),aliases={}
 for(const [file,s] of Object.entries(sites)){
  const area=maps.get(file),actor={...area,x:s.x*16,y:s.y*16}
  const img=canvas((s.w??area.w)+64,(s.h??area.h)+64)
  const g=img.getContext('2d',{willReadFrequently:true})
  g.translate(32,32)
  const inside=s.roof?building(g,area,s,actor):cave(g,area,s,rock)
  const layer={img,x:s.x*16-32,y:s.y*16-32,w:img.width,h:img.height,patches:{}}
  const index=patchIndex(area.file)
  for(let y=0;y<area.h;y+=8)for(let x=0;x<area.w;x+=8){
   const id=index(x,y)
   if(id!==undefined&&inside(x>>4,y>>4))(layer.patches[id]??=[]).push(x+32,y+32)
  }
  // Retain one bit of occupancy per pixel for the irregular rock and
  // building silhouettes, instead of keeping a second full RGBA image.
  const data=g.getImageData(0,0,img.width,img.height).data
  const mask=new Uint8Array(img.width*img.height/8)
  for(let i=0;i<mask.length*8;i++)if(data[4*i+3])mask[i>>3]|=1<<(i&7)
  function contains(u,v){
   const x=Math.floor(u-layer.x),y=Math.floor(v-layer.y)
   const i=y*img.width+x
   return x>=0&&y>=0&&x<img.width&&y<img.height&&!!(mask[i>>3]&(1<<(i&7)))
  }
  const view={x:layer.x,y:layer.y,w:layer.w,h:layer.h,contains}
  const [x,y]=s.doors[0]
  const entrance={x:x*16,y:y*16,w:16,h:16}
  byArea.set(area,{...s,area,actor,layer,view,entrance,
   atDoor:(u,v)=>s.doors.some(([x,y])=>{
    const dx=Math.abs(u/16-x-.5),dy=v/16-y
    if(s.roof)return dx<(s.alias==='TrainerHill'?2.5:4.5)&&dy>=-7&&dy<1
    return dx<1.5&&Math.abs(dy)<1.5
   })})
  if(s.alias)aliases[s.alias]=area.file
  aliases[area.file]=area.file
 }
 return {byArea,aliases}
}

// Indoor layouts are never regional layers. A menu or Pokédex destination
// points at the exterior. Only a click on that entrance opens the room.
export function caveEntrances(areas,fronts,caldera){
 const maps=new Map(areas.map(a=>[a.file,a])),groups=[],byRoom=new Map(),aliases={}
 function door(x,y,shape='mouth'){
  const rock=shape==='rock'
  return {x:x+.5,y:y-(rock?1:.5),contains(u,v){
   const dx=Math.abs(u-x-.5),dy=v-y
   if(rock)return dy>=-3&&dy<1&&dx<(dy<-2?1.5:2.5)
   if(shape==='shoal')return dy>=-19&&dy<1&&u>=x-(dy<-16?0:6)&&u<x+12
   if(shape==='station')return dy>=-3&&dy<1&&dx<1.6
   if(shape==='aqua')return dy>=-3&&dy<1&&dx<2.5
   return dx<1.5&&dy>=-1.5&&dy<1
  }}
 }
 function add(files,doors,alias){
  const rooms=files.map(f=>maps.get(f))
  const group={rooms,doors}
  groups.push(group)
  for(const a of rooms){
   byRoom.set(a,group)
   aliases[a.file]=a.file
  }
  if(alias)aliases[alias]=files[0]
  return group
 }
 const section=prefix=>areas.filter(a=>a.file.startsWith(prefix+'_')).map(a=>a.file)
 add(section('MeteorFalls'),[door(27,77),door(48,63)],'MeteorFalls')
 add(['FieryPath'],[door(171,56),door(182,30)])
 add(section('GraniteCave'),[door(48,356)],'GraniteCave')
 const shoal=add(section('ShoalCave'),[door(662,79,'shoal')],'ShoalCave')
 shoal.tides=['Low','High'].map(tide=>shoal.rooms.filter(a=>a.file.startsWith('ShoalCave_'+tide)))
 // Underwater_Route128 has its water door at (38,26). Dive in
 // the trench directly south, one tile below the surface reef.
 const sea=maps.get('Route128')
 const pool={x:sea.x/16+38.5,y:sea.y/16+27.5,route:'Route128',
  contains(u,v){return Math.abs(u-this.x)<3.5&&v>=this.y-.5&&v<this.y+3.5}}
 add([...section('SeafloorCavern'),'Underwater_SeafloorCavern'],[pool],'SeafloorCavern')
 maps.get(high).objects=maps.get(low).objects
 add(['ScorchedSlab'],[door(379,23,'rock')])
 add([upper,lower],[door(628,331),{...door(583,379),floor:1}],'ArtisanCave')
 add(['DesertRuins'],[door(229,87,'rock')])
 add(['IslandCave'],[door(9,280,'rock')])
 add(['AncientTomb'],[door(367,55,'rock')])
 add(['NewMauville_Inside'],[door(235,184,'station')],'NewMauville')
 add(['AquaHideout_1F','AquaHideout_B1F','AquaHideout_B2F'],[door(550,75,'aqua')],'AquaHideout')

 const patches=scriptedDoors()
 for(const step of patches){
  const pass=step.route==='JaggedPass',route=maps.get(step.route)
  // Jagged Pass is stitched into the summit at this offset.
  const x=(pass?127:route.x/16)+step.x,y=(pass?31:route.y/16)+step.y
  const layer={...step.layer,x:x*16,y:y*16}
  const deep=layer.w===64
  const entry=deep?{x:x+2,y:y+2,contains:(u,v)=>u>=x&&u<x+4&&v>=y&&v<y+4}:door(x,y+1)
  Object.assign(step,entry,{layer,deep})
 }
 const magma=section('MagmaHideout')
 add(magma,patches.filter(d=>d.route==='JaggedPass'),'MagmaHideout')
 function weather(files,deep,route,alias){
  const choices=patches.filter(d=>d.route!=='JaggedPass'&&d.deep===deep)
  const group=add(files,[choices.find(d=>d.route===route)],alias)
  group.choices=choices
 }
 weather(['TerraCave_End','TerraCave_Entrance'],false,'Route116','TerraCave')
 weather(['MarineCave_End','MarineCave_Entrance','Underwater_MarineCave'],true,'Route105','MarineCave')
 // The miniature is part of Route 108. Boarding opens the native deck.
 const coast=maps.get('Route108'),sx=coast.x/16+29.5,sy=coast.y/16+6.5
 add(['AbandonedShip_Deck',...section('AbandonedShip').filter(f=>f!=='AbandonedShip_Deck')],
  [{route:coast.file,x:sx,y:sy,contains:(u,v)=>u>=sx-2.5&&u<sx+3&&v>=sy-3&&v<sy+.5}], 'AbandonedShip')
 const anchor=(route,x,y)=>({route:route.file,x:route.x/16+x+.5,y:route.y/16+y+.5,contains:()=>false})
 const chamber=maps.get('Route134')
 add(['SealedChamber_OuterRoom','SealedChamber_InnerRoom','Underwater_SealedChamber'],
  [anchor(chamber,60,31)],'SealedChamber')
 add(['Underwater_SootopolisCity'],[{route:caldera.city.file,x:caldera.x+29.5,y:caldera.y+53.5,contains:()=>false}])
 for(const a of areas.filter(a=>a.file.startsWith('Underwater_Route'))){
  const route=maps.get(a.file.slice(11))
  const pool=patches.find(p=>p.deep&&p.route===route.file)
  const [y,x]=route.pool?.runs.split(';')[0].split(',').map(Number)??[]
  add([a.file],[pool??anchor(route,x,y)])
 }
 // Field coordinates are in metatiles. Sootopolis moves with its crater.
 for(const {town,bounds,doors,rooms,label} of fronts){
  const area=maps.get(town),city=area===caldera.city
  const [left,w,h]=bounds
  const entries=doors.map(([x,y])=>{
   const dx=x+(city?caldera.x:area.x/16),dy=y+(city?caldera.y:area.y/16)
   return {route:town,x:dx+.5,y:dy+.5,contains(u,v){
    // Only the central nine columns continue beyond the tower shoulders.
    if(rooms[0]==='BattleFrontier_BattleTowerLobby'&&v<dy+1-h){
     return v>=dy-22&&u>=dx-4&&u<dx+5
    }
    return u>=dx-left&&u<dx-left+w&&v>=dy+1-h&&v<dy+1
   }}
  })
  const group=add(rooms,entries,rooms[0].replace(/_(1F|Entrance)$/,''))
  group.label=label
 }
 function find(u,v,allowBuildings=true){
  for(const group of groups){
   if(!allowBuildings&&group.rooms[0].indoor==='building')continue
   for(const d of group.doors)if(d.contains(u/16,v/16))return {group,door:d}
  }
 }
 const layers=()=>groups.flatMap(g=>g.doors.filter(d=>d.layer).map(d=>d.layer))
 return {byRoom,aliases,find,layers}
}

// Resolve water clicks in metatile space so a trench doesn't need thousands
// of buttons. Ordinary door elements take priority over the water below.
export function waterActions(areas,caldera,caves){
 const maps=new Map(areas.map(a=>[a.file,a]))
 const pools=new Map()
 for(const a of areas){
  if(!a.pool)continue
  const cells=new Set()
  for(const run of a.pool.runs.split(';')){
   const [y,left,right]=run.split(',').map(Number)
   for(let x=left;x<=right;x++)cells.add(y*256+x)
  }
  pools.set(a,cells)
 }
 const has=(a,x,y)=>x>=0&&y>=0&&x<a.w/16&&y<a.h/16&&pools.get(a)?.has(y*256+x)
 const surface=areas.filter(a=>a.pool&&!a.pool.surface&&!a.site&&a!==caldera.city)
 const marine=caves.byRoom.get(maps.get('Underwater_MarineCave'))
 const at=(a,x,y)=>[x+(a===caldera.city?caldera.x:a.x/16),y+(a===caldera.city?caldera.y:a.y/16)]
 // Associate the displaced Route 126 trenches with the closest valid seabed.
 const deep=maps.get('Underwater_Route126')
 function closest(cells,x,y){
  let best,d=Infinity
  for(const id of cells){
   const u=id%256,v=Math.floor(id/256),dist=(x-u)**2+(y-v)**2
   if(dist<d){best=[u,v];d=dist}
  }
  return best
 }
 const rim=new Map()
 for(const id of caldera.diveTiles){
  const x=id%256-64,y=Math.floor(id/256)-64
  const target=closest(pools.get(deep),x+26,y-14)
  rim.set(id,target)
 }
 function dive(u,v,filled){
  const x=Math.floor(u/16),y=Math.floor(v/16)
  if(filled){
   const patch=marine.choices.find(d=>d.contains(x+.5,y+.5))
   if(patch)return {to:maps.get('Underwater_'+patch.route),landing:[x-maps.get(patch.route).x/16,y-maps.get(patch.route).y/16],patch}
   if(has(caldera.city,x-caldera.x,y-caldera.y))return {to:maps.get('Underwater_SootopolisCity'),landing:[9,6]}
   const i=x-caldera.route.x/16,j=y-caldera.route.y/16
   const target=rim.get((j+64)*256+i+64)
   if(i>=-64&&i<192&&target)return {to:deep,landing:target}
  }
  for(const a of surface){
   if(filled&&a===caldera.route)continue
   const i=x-a.x/16,j=y-a.y/16
   if(has(a,i,j)){
    const [file,tx=i,ty=j]=a.pool.target
    return {to:maps.get(file),landing:[tx,ty]}
   }
  }
 }
 function action(a,x,y,arrival,filled){
  if(!a?.pool||!has(a,x,y))return
  if(a===caldera.city)return {to:maps.get('Underwater_SootopolisCity'),landing:[9,6],label:'Dive · Sootopolis'}
  const special=a.pool.special
  const [file,tx=x,ty=y]=special&&x===special[0]&&y===special[1]?special.slice(2):a.pool.target
  const to=maps.get(file)
  const label=(a.pool.surface?'Surface':'Dive')+' · '+to.name
  if(to.site)return {to,landing:[tx,ty],label}
  let [u,v]=at(to,tx,ty)
  if(filled&&to===caldera.route){
   if(arrival?.landing?.[0]===tx&&arrival.landing[1]===ty)return {to,label,point:[arrival.door.x,arrival.door.y]}
   let dist=Infinity
   for(const [id,[i,j]] of rim){
    const d=(i-tx)**2+(j-ty)**2
    if(d<dist){dist=d;u=to.x/16+id%256-64;v=to.y/16+Math.floor(id/256)-64}
   }
  }
  // The weather event only paints one 4×4 pool at a time.
  if(!has(to,tx,ty)&&to!==caldera.route&&arrival?.patch)return {to,label,point:[arrival.patch.x,arrival.patch.y]}
  return {to,label,point:[u+.5,v+.5]}
 }
 return {dive,action}
}
