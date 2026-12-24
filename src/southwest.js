import {west} from '/habitats-west.js'
import {east} from '/habitats-east.js'
import {oceans} from '/habitats-ocean.js'
import {inland} from '/pilot-inland.js'
import {marine} from '/pilot-sea.js'
import {patchIndex} from '/motion.js'
// All bounds are in Emerald metatiles. Original maps always take precedence.
// The silhouettes follow the three lobes on the PokéNav near Littleroot.
const southwestBounds=[[140,240,60,20],[40,260,80,40],[140,260,60,40],[40,300,160,40],[80,340,120,20]]
export function southwest(areas){
 return renderTerrain(areas,southwestBounds,40,240,160,120)
}
// Complete the palm islet where Route 107 meets the east edge of Route 106.
// The palm at x80 starts a new crown on Route 107's first row.
const palmTop=[352,352,353,354,354,355,355,356,357,358]
const palmIslet=(x,y)=>x>=80&&x<=89&&y<360&&y>=palmTop[x-80]
function paintPalms(tile,x,y){
 const first=palmTop[x-80],lastTop=x===81||x===85?357:0
 if(x===89){tile('Route107',y===first?22:9,y===first?3:0,x,y);return}
 if(y===first){tile('Route106',79,12,x,y);return}
 if(y===lastTop){tile('Route106',78,15,x,y);return}
 const trunk=x===80&&y===359||y===lastTop-1
 tile('Route106',78,trunk?14:13,x,y)
}

// Dewford's western border repeats palm foliage (0x243) in Emerald.
// Continue Route 106's palms to Granite Cave and the south beach.
// ^ crown, # foliage, v trunk. Spaces leave small clearings in the sand.
const dewfordPalms=[
 '#######v##vv####v###',
 '#######^#v  ####^###',
 'v#######v  ^v##v##v#',
 ' v#v####^^^#^#v^##^#',
 ' ^v #########v^##v##',
 ' #  vv#v#vvvv^###^##',
 ' #^^^^#^#^^^^#######',
 ' v####v#v######v##v#',
 ' ^v###^#^####v#^##^#',
 ' #^#v#vv###v#^######',
 ' ###^v  ###^###v####',
 ' ####  ^##v###v^####',
 ' ##v#^^#v#^v##^##v##',
 ' v# ###v v# v####^##',
 '  v vvv   v^^###v###',
 '           #####^###',
 '           ##v####v#',
 '           #v^##v#^#',
 '           v^###^###',
 '            vvvvvvvv'
]
const dewfordTiles={'^':[0,3],'#':[0,0],v:[0,2]}

// The forest at the west edges of Route 110 and Slateport ends in
// the same low riverbank. Turn the sand ledge at its inside corner,
// then run the wet face down to the source map's half-tile bend.
function forestBank(stamp,y,foot){
 stamp('Route118',31,2.5,199.5,y,.5,.5)
 stamp('Route118',29,0,199.5,y+.5,.5,1.5)
 stamp('Route109',27,32,199,y+.5,.5,1)
 stamp('Route109',27,35,199,y+1.5,.5,.5)
 for(let row=y+2;row<=foot;row++)stamp('Route119',19,row===foot?31:30,199,row)
}

// A scattered boulder covers 2×2 tiles. Leave one water tile around it
// so it cannot plug a beach corner or meet a moving crest on three sides.
function offshore(x,y,sea){
 for(let j=-1;j<=2;j++)for(let i=-1;i<=2;i++)if(!sea(x+i,y+j))return false
 return true
}

const sourceIndex={}
// Keep both versions of this one chunk. Reusing the same tile recorder
// means a new shore replaces the old wave patches even during playback.
export function southwestPilots(areas,wildlife,sheets){
 const actors={x:0,y:0,objects:[]}
 const catalog=new Map(Object.values(wildlife.maps).flat().map(o=>[o.title,o]))
 const berries=areas.find(a=>a.file==='Route123').objects.filter(o=>o.kind==='berry_trees')
 const orchard={x:0,y:0,objects:[]}
 const pilots={actors,orchard,berry(x,y,sourceIndex=0){
  orchard.objects.push({...berries[sourceIndex],x,y})
 },guest(title,x,y,radius=1,region='southwest'){
  const species=catalog.get(title)
  const sheet=sheets.get('wild:'+title)
  if(!species||!sheet)throw Error('Missing habitat sprite '+title)
  // Reuse the species' Emerald movement commands within a clear patch.
  const graph={}
  for(let i=-radius;i<=radius;i++)for(let j=-radius;j<=radius;j++){
   graph[i+','+j]=(j>-radius?'U':'')+(i<radius?'R':'')+(j<radius?'D':'')+(i>-radius?'L':'')
  }
  actors.objects.push({...species,x,y,region,sheet,path:{...species.path,graph}})
 }}
 pilots.layer=renderTerrain(areas,southwestBounds,40,240,160,120,null,pilots)
 return pilots
}
function renderTerrain(areas,regions,left,top,width,height,part,pilots){
 const img=document.createElement('canvas')
 img.width=width*16;img.height=height*16
 const g=img.getContext('2d')
 const atlas=Object.fromEntries(areas.map(a=>[a.file,a.img]))
 g.translate(-left*16,-top*16)
 g.beginPath()
 for(const [x,y,w,h] of regions){
  if(!part)for(const a of areas){
   if(x*16<a.x+a.w&&(x+w)*16>a.x&&y*16<a.y+a.h&&(y+h)*16>a.y)throw Error('Terrain overlaps '+a.name)
  }
  g.rect(x*16,y*16,w*16,h*16)
 }
 g.clip()
 // Later stamps replace earlier animation assignments, including water
 // underneath rocks. Index each donor on first use and clip every
 // 8-pixel patch to the same bounds as the painted metatiles.
 const cells=new Map()
 const contains=part?.contains??((x,y)=>regions.some(([l,t,w,h])=>x>=l&&y>=t&&x<l+w&&y<t+h))
 function record(name,u,v,x,y,w=8,h=8){
  const lookup=name?(sourceIndex[name]??=patchIndex(name)):null
  for(let j=0;j<h;j+=8)for(let i=0;i<w;i+=8){
   if(!contains((x+i)/16,(y+j)/16))continue
   const key=(y+j-top*16)*img.width+x+i-left*16
   const id=lookup?.(u+i,v+j)
   if(id===undefined)cells.delete(key)
   else cells.set(key,id)
  }
 }
 function tile(name,u,v,x,y,w=1,h=1,animate=true){
  record(animate?name:null,u*16,v*16,x*16,y*16,w*16,h*16)
  g.drawImage(atlas[name],u*16,v*16,w*16,h*16,x*16,y*16,w*16,h*16)
 }
 const water=(x,y)=>tile('Route109',2,0,x,y)
 const grass=(x,y)=>tile('LittlerootTown',10,0,x,y)
 const rock=(x,y,blue=false)=>tile('Route105',7,blue?0:2,x,y,2,2)
 // The top four rows of each crown belong to the tile above the trunk.
 // Draw after the grass pass so adjacent cells cannot overwrite those rows.
 const id=(x,y)=>y*256+x
 const trees=new Set()
 function tree(x,y){
  const above=trees.has(id(x,y-2))
  if(above)g.drawImage(atlas.Route101,0,28,32,4,x*16,y*16-4,32,4)
  else treeTips(g,atlas.LittlerootTown,x,y,1)
  g.drawImage(atlas.Route101,32,176,32,32,x*16,y*16,32,32)
 }
 // Route 109's offshore beach is shifted 8 pixels horizontally. Assemble
 // 8-pixel quadrants from its straight edges and four convex corners.
 function beach(x,y,at){
  for(const dx of [-1,1])for(const dy of [-1,1]){
   const side=!at(x+dx,y),end=!at(x,y+dy)
   const inner=!side&&!end&&!at(x+dx,y+dy)
   // An inlet turning around this quadrant has water only on the
   // diagonal. Its concave foam is a separate Emerald animation.
   const corner=dx<0?424:dy<0?464:480
   const sx=inner||(side&&end)?corner:side?(dx<0?392:528):dx<0?432:440
   const sy=inner?(dy<0?464:544):end?(dy<0?448:560):dy<0?512:520
   const l=16*x+(dx>0?8:0),t=16*y+(dy>0?8:0)
   record('Route109',sx,sy,l,t)
   g.drawImage(atlas.Route109,sx,sy,8,8,l,t,8,8)
  }
 }
 // The original ledges have a grass underlay. Cache each exposed
 // corner or full rim tile over the local soil, preserving every pixel of the rock face.
 const ashBanks=new Map()
 function ashBank(name,u,v,x,y,gray,size=8){
  const dryCorner=name==='Route106'&&u===40.5&&v===12&&x<40&&y<13
  const k=[name,u,v,gray,size,dryCorner].join(',')
  let img=ashBanks.get(k)
  if(!img){
   img=document.createElement('canvas')
   img.width=img.height=size
   const c=img.getContext('2d',{willReadFrequently:true})
   c.drawImage(atlas[name],u*16,v*16,size,size,0,0,size,size)
   const face=c.getImageData(0,0,size,size)
   const p=face.data
   for(let i=0;i<p.length;i+=4)if(p[i+1]>p[i]||(dryCorner&&p[i]===216&&p[i+1]===200&&p[i+2]===128))p[i+3]=0
   c.putImageData(face,0,0)
   c.globalCompositeOperation='destination-over'
   c.drawImage(gray?atlas.Route113:atlas.Route114,gray?336:352,gray?80:0,size,size,0,0,size,size)
   ashBanks.set(k,img)
  }
  record(null,0,0,x*16,y*16,size,size)
  g.drawImage(img,x*16,y*16)
 }
 // Emerald's low ledges use separate lit west and shaded east walls.
 // Work in 8px quarters on the sand side, keeping every tile upright.
 function ledge(x,y,at,shore=false){
  const high=(dx,dy)=>at(x+dx,y+dy)>2
  const coastal=shore&&x>=10&&x<50&&y>=-17&&y<8
  if(coastal){
   // Use the exposed stone on Route 114 and the adjacent ash field.
   // A diagonal crosses two tile quarters, with ash on the inland side.
   for(const dx of [-1,1])for(const dy of [-1,1]){
    const side=high(dx,0),end=high(0,dy)
    const l=dx<0?0:8,t=dy<0?0:8
    if(!side&&!end)continue
    record(null,0,0,x*16+l,y*16+t)
    const bevel=side?high(0,-dy):high(-dx,0)
    for(let j=0;j<8;j++){
     const y0=t+(dy<0?j:7-j)
     const ash=side&&end?8-j:0
     const start=bevel&&!side?j:ash
     const stop=bevel&&side&&!end?j+1:8
     const draw=(u,v,start,w)=>{
      const x0=l+(dx<0?start:8-start-w)
      g.drawImage(atlas.Route114,16*u+x0,16*v+y0,w,1,x*16+x0,y*16+y0,w,1)
     }
     if(ash)draw(22,0,0,ash)
     // Offset the stone six pixels to include its shaded edge.
     if(stop>start)draw(4,25+6/16,start,stop-start)
    }
   }
   return
  }
  for(const dx of [-1,1])for(const dy of [-1,1]){
   const side=high(dx,0),end=high(0,dy),diagonal=high(dx,dy)
   if(!side&&!end&&!diagonal)continue
   const west=dx<0,l=west?x:x+.5,t=dy<0?y:y+.5
   function bank(u,v,name='Route118'){
    if(fallarbor(x,y)||ashCoast(x,y))ashBank(name,u,v,l,t,x>=115)
    // A donor with the correct rock may also have an animated shore.
    else tile(name,u,v,l,t,.5,.5,false)
   }
   if(side&&!end){
    bank(west?5.5:29,dy<0?0:.5)
   }else if(dy<0){
    // Inside bends, straight fronts and sand-backed outside bends.
    if(side)bank(west?19.5:31,2.5)
    else if(end)bank(west?30:30.5,2.5)
    else bank(west?20.5:29,2.5)
   }else if(end){
    // Seen from behind, only Mossdeep's two-pixel rim and its ends show.
    if(side||!diagonal)bank(west?46:72.5,west?7:8,'MossdeepCity')
    else bank(west?52:52.5,4,'MossdeepCity')
   }else if(west){
    // General 0x11F isn't in the source maps. Its rock is identical to
    // 0xFF on Route 118. Copy its opaque runs over sand instead of grass.
    bank(21.5,0)
    const widths=[1,2,4,5,5,6,6,7]
    for(let i=0;i<8;i++)g.drawImage(atlas.Route118,88,144+i,widths[i],1,l*16,t*16+i,widths[i],1)
   }else bank(40.5,12,'Route106') // 0x11E with the surf disabled
  }
 }
 if(part){
  part.paint({tile,water,grass,rock,beach,ledge,ashBank,g,atlas})
  return finish()
 }
 function paintSouthwest(){
  const noise=(x,y)=>{const a=Math.sin(x*73.42+y*113.61)*35743.3;return a-Math.floor(a)}
  // Outline the west cape, the small peninsula and the eastern shore of the inlet.
  const land=[
  [[36,254],[146,230],[146,244],[148,250],[146,257],[149,266],[148,274],[150,280],[149,293],[151,297],[154,305],[153,312],[146,320],[137,321],[133,319],[126,322],[117,319],[111,313],[110,307],[112,301],[112,298],[110,294],[107,292],[106,294],[99,300],[90,301],[83,298],[81,291],[87,284],[96,281],[98,277],[85,274],[76,275],[69,273],[62,268],[52,266],[43,262]],
  [[164,232],[207,230],[207,259],[198,264],[191,263],[188,270],[183,278],[175,283],[165,285],[158,281],[160,275],[167,270],[172,264],[172,258],[167,254],[163,248]],
  [[93,307],[99,306],[103,310],[101,314],[95,315],[91,312]],
  [[162,316],[166,314],[170,317],[169,322],[164,323],[161,320]]
  ]
  function inside(poly,x,y){
   let hit=false
   for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [u,v]=poly[i],[s,t]=poly[j]
    if((v>y)!=(t>y)&&x<(s-u)*(y-v)/(t-v)+u)hit=!hit
   }
   return hit
  }
  function level(x,y){
   if(y>=274&&y<304&&x>=115&&x<146)return 9
   if(y<244)return x>=146&&x<164?0:9
   if(y<262&&x>=140&&x<144)return 9
   if(y<264&&x<120)return 9
   if(x<46&&y<269)return 9
   if(x<52&&y<268)return 9
   // Snap the outline to 2 × 2 metatile steps, leaving room for a
   // complete beach corner on both ends of every step.
   const u=Math.floor(x/2)*2+1,v=Math.floor(y/2)*2+1
   return land.some(poly=>inside(poly,u,v))?9:0
  }
  const heights=new Map()
  for(let y=235;y<365;y++)for(let x=35;x<205;x++)heights.set(id(x,y),level(x,y))
  const at=(x,y)=>heights.get(id(x,y))??0
  for(let k=1;k<=5;k++){
   for(let y=236;y<364;y++)for(let x=36;x<204;x++)
    if(at(x,y)===9&&Math.min(at(x-1,y),at(x+1,y),at(x,y-1),at(x,y+1))<k)heights.set(id(x,y),k)
  }
  // Continue the inlet's raised banks before opening out onto the beach.
  for(let y=236;y<244;y++)for(const x of [144,145,164,165])heights.set(id(x,y),4)
  // Route 105 ends with a raised, tree-lined headland.
  for(let y=260;y<268;y++)for(let x=39;x<46;x++)heights.set(id(x,y),4)
  for(let y=240;y<360;y++)for(let x=40;x<200;x++){
   if(palmIslet(x,y)){paintPalms(tile,x,y);continue}
   const h=at(x,y)
   if(!h){water(x,y);continue}
   if(h<=2)beach(x,y,at)
   else grass(x,y)
  }
  for(let y=240;y<324;y++)for(let x=40;x<200;x++){
   if(at(x,y)===2||at(x,y)===1)ledge(x,y,at)
  }
  for(let y=240;y<244;y++){
   tile('Route103',26,19,146,y)
   tile('Route103',43,19,163,y)
  }
  // Finish the two vertical banks with their inward turns at the beach.
  tile('Route103',26,4,146,244,1,.5)
  tile('Route103',37,2,163,244,1,.5)
  // Carry the small conifers south from Route 103 and west from
  // Route 110. End each column with a visible trunk above the grass.
  const forest=new Set()
  for(let x=164;x<200;x++){
   const end=240+[4,4,2,2,4,6,6,4,4,2,4,6,6,8,6,8,10,12][Math.floor((x-164)/2)]
   for(let y=240;y<264;y++){
    const rim=y<246?4:y<252?6:y<256?4:y<260?8:4
    if((y<end||x>=200-rim)&&at(x,y)>2)forest.add(id(x,y))
   }
  }
  for(const key of forest){
   const x=key%256,y=Math.floor(key/256)
   const top=y>240&&!forest.has(key-256),bottom=!forest.has(key+256)
   tile('SlateportCity',5,bottom?7:4,x,y)
   if(top)tile('Route110',10,96,x,y,1,.5)
  }
  // Irregular glades break up the tree canopy without creating walkable routes.
  for(let y=240;y<324;y+=2)for(let x=40;x<200;x+=2){
   const h=Math.min(at(x,y),at(x+1,y),at(x,y+1),at(x+1,y+1))
   const edge=(x===118||x===140)&&y<300||y===300&&x>=120&&x<140||y===260&&x<120||y===240
   if(h<3||forest.has(id(x,y))||forest.has(id(x+1,y))||forest.has(id(x,y+1))||forest.has(id(x+1,y+1)))continue
   const field=Math.sin(x*.24+y*.18)+Math.sin(y*.43-x*.09)+Math.cos(x*.47-y*.27)+noise(x,y)
   if(edge||x<46&&y<268||field>-.66){
    trees.add(id(x,y))
   }
   else if(field<-1.65)tile('Route101',2,2,x,y,2,2)
   else if(noise(y,x)<.23)tile('LittlerootTown',0,8,x,y)
  }
  if(pilots){
   const vacant=(x,y)=>contains(x,y)&&at(x,y)>=3&&!forest.has(id(x,y))
   pilots.forest=inland({areas,vacant,guest:pilots.guest,tile(file,u,v,x,y,w=1,h=1){
    for(let i=0;i<w;i++)for(let j=0;j<h;j++)trees.delete(id((x+i)&~1,(y+j)&~1))
    tile(file,u,v,x,y,w,h)
   }})
  }
  for(const key of trees)tree(key%256,Math.floor(key/256))
  // Keep the last trunk level with its neighbours above Slateport.
  tile('Route103',51,6,199,260)
  tile('Route103',63,5,199,261)
  tile('Route118',30,2.5,199,262,.5,.5)
  forestBank(tile,262,264)
  for(let x=40;x<46;x++)tile('Route105',39,8,x,268)
  tile('Route119',15,1,46,268)
  const sea=(x,y)=>!at(x,y)
  for(const [u,v,count] of [[52,273,6],[71,282,5],[88,306,4],[114,321,5],[143,325,6],[175,288,5],[158,301,4],[171,322,4],[61,313,4],[185,336,5],[105,341,3],[150,251,3]]){
   for(let k=0;k<count;k++){
    const x=u+2*k,y=v+Math.round(2*Math.sin(k*.9+v))
    if(offshore(x,y,sea))rock(x,y,noise(x,y)>.5)
   }
  }
  if(pilots)pilots.sea=marine({areas,tile,beach,guest:pilots.guest,
   vacant:(x,y)=>contains(x,y)&&!at(x,y)&&!palmIslet(x,y)})
 }
 function finish(){
 const patches={}
 for(const [key,id] of cells){
  const coords=patches[id]??=[]
  coords.push(key%img.width,Math.floor(key/img.width))
 }
 return {img,patches,x:left*16,y:top*16,w:img.width,h:img.height}
 }
 paintSouthwest()
 return finish()
}

// The PokéNav places the Frontier at (22,12), directly below Route 130.
// Keep the island's native pixels and leave a channel north of its pier.
export function placeLandmarks(world){
 // The event islands have no PokéNav coordinates. Their positions in
 // islands.json are fixed atlas choices. Sky Pillar faces Route 131's cave.
 const places=world.extra.filter(a=>a.position).map(a=>[a.file,...a.position])
 for(const [file,x,y] of [['BattleFrontier',544,324],['SafariZone',404,-20],['SkyPillar(Exterior)',514,234],...places]){
  const i=world.extra.findIndex(a=>a.file===file)
  if(i<0)continue
  const [a]=world.extra.splice(i,1)
  if(file==='SkyPillar(Exterior)')a.name='Sky Pillar'
  Object.assign(a,{x:x*16,y:y*16})
  world.areas.push(a)
 }
}

// Route 104 leaves 8–12 tiles between the gates. Keep the full
// playable interior east of the route, with a separate approach to each gate.
// Coordinates here are global metatiles, on the same grid as the canopy.
// The outline advances two metatiles per crown. From row 222 on,
// turn the corner and step the southern edge back from Petalburg City.
const woodsNorth=[180,176,174,174,172,170,170,172,172,170,170,172,174,176,176,174,174,176,176,176,174,174,176,176,174,174,176,178,180,184,190]
const woodsEast=[96,96,98,98,98,100,100,98,100,102,102,100,100,100,98,98,100,100,100,98,96,96]
const woodsSouth=[224,224,226,226,224,228,228,228,228,228,228,228,228,228,228,228,226,226,228,228,226,226,224,224,226,226,224,224]
function shaded(x,y){
 if(x<40||x>=102||y<170||y>=228)return false
 const column=(x-40)>>1
 if(y<woodsNorth[column])return false
 if(y>=222)return x<96&&y<woodsSouth[column]
 return y<178||x<woodsEast[(y-178)>>1]
}
export function petalburgWoods(areas,pilots){
 const woods=areas.find(a=>a.file==='PetalburgWoods')
 const route=areas.find(a=>a.file==='Route104')
 const X=48,Y=178
 const left=8,top=168,width=96,height=62
 const img=Object.assign(document.createElement('canvas'),{width:width*16,height:height*16})
 const g=img.getContext('2d')
 g.translate(-left*16,-top*16)
 function stamp(src,u,v,x,y,w=1,h=1){
  g.drawImage(src.img,u*16,v*16,w*16,h*16,x*16,y*16,w*16,h*16)
 }
 // Keep the three paths apart so the east gate still leads to its own clearing.
 const path=new Set(),grass=new Set(),key=(x,y)=>y*128+x
 function patch(set,x,y,w,h){
  for(let j=0;j<h;j++)for(let i=0;i<w;i++)set.add(key(x+i,y+j))
 }
 function open(...args){patch(path,...args)}
 function tall(...args){patch(grass,...args)}
 // Leave the two pines just east of the northern fence two tiles high.
 open(10,210,2,3);open(12,211,6,2);open(14,210,4,1)
 open(16,211,12,2);open(24,210,8,3);open(30,210,12,2)
 open(38,209,2,1);open(40,208,6,4);open(44,196,2,14);open(42,200,6,6)
 open(42,190,4,8);open(42,186,6,6);open(46,176,2,14)
 open(46,174,12,4);open(52,172,4,4);open(56,174,10,2);open(62,174,2,10)
 tall(18,211,3,1);tall(27,210,4,1);tall(39,210,3,2);tall(43,201,2,3)
 tall(42,190,2,3);tall(46,186,2,2);tall(50,174,3,2);tall(54,172,2,2)
 open(10,216,2,3);open(10,216,10,2);open(16,215,8,3);open(22,216,8,2)
 open(28,215,6,3);open(32,214,12,3);open(42,214,6,4);open(44,216,6,4)
 open(48,218,10,2);open(54,218,6,4);open(58,218,8,2);open(64,216,2,4)
 tall(15,217,3,1);tall(20,215,2,1);tall(29,216,2,2);tall(37,214,4,1)
 tall(44,214,2,2);tall(56,220,3,2)
 open(32,220,2,3);open(32,220,10,2);open(40,220,4,4)
 open(42,222,10,2);open(50,222,4,4);open(52,224,16,2)
 open(64,222,8,4);open(70,222,8,2);open(76,220,6,4)
 open(80,218,6,4);open(84,216,2,4)
 tall(37,220,2,1);tall(40,221,2,3);tall(62,225,2,1);tall(67,222,3,2);tall(78,220,2,2)
 // Widen three shaded pockets on the approach trails only. The original
 // interior starts at (48,178) and ends before row 218.
 if(pilots){
  open(50,172,8,4);open(54,176,4,2)
  tall(50,173,2,2);tall(55,172,3,1);tall(56,175,2,2)
  open(42,198,4,8);open(40,200,2,4)
  tall(40,200,2,2);tall(42,203,2,2)
  open(54,218,8,4);open(60,220,4,2)
  tall(54,219,2,2);tall(59,218,2,2)
  for(const [name,x,y] of [['Silcoon',54,174],['Shroomish',44,202],['Slakoth',57,220]]){
   for(let j=y-1;j<=y+1;j++)for(let i=x-1;i<=x+1;i++){
    if(!shaded(i,j)||!path.has(key(i,j)))throw Error('Blocked forest path '+[i,j])
   }
   pilots.guest(name,x,y,1,'woods')
  }
 }
 const trail=(x,y)=>path.has(key(x,y))
 function floor(x,y){
  const high=grass.has(key(x,y))
  if(x<40)stamp(route,high?12:14,high?41:26,x,y)
  else stamp(woods,high?38:14,high?4:8,x,y)
 }
 // Reuse the route's small tree tips, middle foliage and exposed trunks.
 stamp(route,2,5,38,208,2,1)
 stamp(route,10,0,38,222,2,1)
 for(let x=10;x<40;x++){
  const first=x<12?210:209,last=x<32?218:x<38?222:221
  for(let y=first;y<=last;y++){
   if(trail(x,y))floor(x,y)
   else if(trail(x,y+1))stamp(route,0,37,x,y)
   else if(trail(x,y-1))stamp(route,14,28,x,y)
   else if(x>=38)stamp(route,32,27,x,y)
  }
 }
 // Route 104's two southern doorways end one row beyond the trails.
 // Replace the half-shaded grass (0x317) left by the former canopy.
 for(const [x,y] of [[10,219],[32,223]])stamp(route,14,26,x,y,2,1)
 // The broadleaf fringe uses the forest palette. Each 2×2 crown has
 // four pixels of leaves in the previous row, including at the shadow edge.
 const inside=(x,y)=>x>=X&&x<X+48&&y>=Y&&y<Y+40
 const tree=(x,y)=>shaded(x,y)&&!trail(x,y)
 for(let y=170;y<228;y+=2)for(let x=40;x<102;x+=2){
  if(!shaded(x,y))continue
  if(trail(x,y)){
   for(let j=0;j<2;j++)for(let i=0;i<2;i++)floor(x+i,y+j)
  }else if(!inside(x,y)){
   const trunk=trail(x,y+2)
   stamp(woods,trunk?4:0,trunk?6:0,x,y,2,2)
  }
 }
 // The last four rows behind the two southern gates are padding.
 // Continue the forest floor through them to meet the separate paths.
 stamp(woods,0,0,X,Y,48,40)
 // The gray warp markers (0x203 and 0x204) belong to the separate
 // map. Continue the shaded floor between the fence posts in the atlas.
 for(const [u,v] of [[14,5],[16,38],[36,38]])stamp(woods,14,8,X+u,Y+v,2,1)
 // The trees on each side of the northern gate are staggered by a
 // row in the original. Continue their crowns up into the new border.
 for(const x of [60,64]){
  stamp(woods,0,0,x,Y-1,2,1)
  stamp(woods,14,39,x,Y-2,2,1)
 }
 // End the trees along the southern paths with exposed trunks and
 // clear the stray leaf tips beneath the fences where a tree was removed.
 for(let x=X;x<X+48;x+=2)if(trail(x,Y+40)){
  if(x===62||x===82)stamp(woods,14,8,x,Y+39,2,1)
  else if(x!==64&&x!==84)stamp(woods,4,7,x,Y+39,2,1)
 }
 for(let y=170;y<228;y+=2)for(let x=40;x<102;x+=2){
  if(!tree(x,y)||y===176&&(x===60||x===64))continue
  if(inside(x,y)&&y!==Y)continue
  if(trail(x,y-2)||!shaded(x,y-2)){
   for(const [u,v,w] of [[12,0,3],[17,0,3],[11,1,10],[9,2,14],[8,3,16]])
    g.drawImage(woods.img,160+u,188+v,w,1,x*16+u,y*16-4+v,w,1)
  }
 }
 // The shade stops at the last trunk. Paint the four leaf rows of
 // each sunlit crown on top, including where the path meets the rim.
 const sun=areas.find(a=>a.file==='LittlerootTown').img
 for(let y=172;y<=228;y+=2)for(let x=40;x<102;x+=2){
  if(shaded(x,y-2)&&!shaded(x,y))treeTips(g,sun,x,y,1)
 }
 const layer={img,x:left*16,y:top*16,w:img.width,h:img.height}
 const actor={...woods,x:X*16,y:Y*16}
 const view={x:(X-6)*16,y:(Y-6)*16,w:58*16,h:54*16,contains(u,v){
  const x=Math.floor(u/16),y=Math.floor(v/16)
  return shaded(x,y)||x>=10&&x<40&&y>=209&&y<223&&trail(x,y)
 }}
 return {woods,route,layer,actor,view}
}

// The PokéNav places Southern Island at (12,14), directly south of Route
// 133. Keep both captures available separately. Local (0,0) is the
// northwest corner of the original pier map, not the completed island.
export function southernIsland(areas){
 const exterior=areas.find(a=>a.file==='SouthernIsland-1')
 const interior=areas.find(a=>a.file==='SouthernIsland-2')
 const x0=342,y0=366,forestX=1,forestY=-14
 const left=-6,top=-22,width=42,height=51
 // Inclusive tile bounds for each row, from the north rim (y=-20)
 // to the pier and ship (y=25). The same outline drives clicks and cliffs.
 const rows=[
  [11,19],[8,22],[6,24],[5,24],[5,26],[3,27],[3,28],[2,28],[0,28],[0,30],
  [-1,31],[-2,31],[-2,31],[-2,32],[-3,32],[-3,32],[-3,32],[-4,32],[-4,32],[-4,32],
  // The exterior supplies the east wall and front terraces from y=0.
  [-4,32],[-4,32],[-4,32],[-4,32],[-3,32],[-3,32],[-3,32],[-3,32],[-3,32],[-2,31],
  [-2,31],[-2,31],[-1,31],[-1,31],[0,31],[0,31],[0,30],[0,30],[0,29],[3,27],
  [6,22],[10,17],[10,17],[10,17],[10,17],[10,16]
 ]
 function contains(u,v){
  const x=Math.floor(u/16)-x0,y=Math.floor(v/16)-y0
  const row=rows[y+20]
  return !!row&&x>=row[0]&&x<=row[1]
 }
 function paint({tile}){
  const coast=exterior.file,grove=interior.file
  const put=(u,v,x,y,w=1,h=1)=>tile(coast,u,v,x,y,w,h)
  const grass=(x,y)=>put(14,8,x,y)
  const crown=(x,y)=>put(20,8,x,y)
  const trunk=(x,y)=>put(3,5,x,y)
  const wall=(x,y,side)=>put(side<0?1:side>0?28:0,0,x,y)
  // Use native water-to-rock corners, never a flipped south-facing cliff.
  for(let y=-20;y<14;y++){
   const [l,r]=rows[y+20]
   const [prevL,prevR]=rows[y+19]??[r+1,l-1]
   const [nextL,nextR]=rows[y+21]
   for(let x=l;x<=(y<0?r:-1);x++){
    if(x===l&&y<0&&x<prevL&&x===nextL)tile('Route110',15,23,x,y)
    else if(x===r&&y<0&&x>prevR&&x===nextR)tile('Route110',18,23,x,y)
    else if(x===l&&x<nextL)put(0,18,x,y)
    else if(x===l&&x>prevL)put(0,13,x,y)
    else if(x<prevL||x>prevR){
     if(x===l)tile('MossdeepCity',47,3,x,y)
     else tile('Route110',x===r?4:0,59,x,y)
    }else if(x===l)put(0,14,x,y)
    else if(x===r)put(32,0,x,y)
    else if(x===prevL&&x>l)tile('Route110',35,20,x,y)
    else if(x===prevR&&x<r)tile('Route110',4,61,x,y)
    else wall(x,y,x===l+1?-1:x===r-1?1:0)
   }
  }
  put(0,0,0,0,33,26)
  // Carry the high ridge down the flanks to the existing terraces.
  const contour=[
   [10,20],[8,22],[7,22],[6,23],[6,25],[4,25],[4,26],[3,27],[2,27],[2,28],
   [1,28],[1,29],[0,29],[0,29],[0,29],[0,30],[-1,30],[-1,30]
  ]
  for(let i=0;i<contour.length;i++){
   const [l,r]=contour[i],y=i-18
   const [pl,pr]=contour[i-1]??[r+1,l-1]
   for(let x=l;x<=r;x++){
    if(x<pl||x>pr)tile('Route110',x===l?34:x===r?37:35,21,x,y)
    else if(x===l||x===r)wall(x,y,x===l?-1:1)
    else if(x===pl||x===pr)tile('Route110',x===pl?35:4,x===pl?20:61,x,y)
   }
  }
  for(let y=0;y<10;y++)wall(-1,y,-1)
  for(let y=-9;y<5;y++)wall(1,y,-1)
  for(let y=-6;y<0;y++)wall(28,y,1)
  put(3,7,-2,-1)
  put(2,7,-3,-1)
  put(0,6,-1,-1)
  put(2,7,-1,10)
  put(2,7,-2,7);put(0,6,-1,7)
  put(2,7,-3,3);put(3,7,-2,3);put(0,6,-1,3)
  // Close the north end with the same small trees as the landing.
  const forest=[
   [11,18],[8,21],[7,22],[7,23],[5,24],[5,25],[5,25],[4,26],
   [3,27],[3,27],[2,27],[2,27],[2,27],[2,27],[2,27],[2,27],[2,27]
  ]
  for(let i=0;i<forest.length;i++){
   const [l,r]=forest[i],y=i-17
   for(let x=l;x<=r;x++){
    const above=i>0&&x>=forest[i-1][0]&&x<=forest[i-1][1]
    if(above)put(3,0,x,y)
    else tile('Route119',18,81,x,y) // Rock behind each exposed crown.
   }
  }
  // Close the grove against the original landing on both sides.
  trunk(2,-1)
  trunk(27,0)
  // Interior exits (13–14,18) meet the exterior entrances (14–15,5).
  // Replace both warp fades with grass to keep the path continuous.
  const inside=(u,v,x,y,w=1,h=1)=>tile(grove,u,v,x+forestX,y+forestY,w,h)
  // Outer trees end in a trunk, then the 4px crown of a larger tree.
  function crowns(x,y,n){
   for(let i=0;i<2*n;i++)trunk(x+i+1,y-16)
   for(let i=0;i<n;i++)inside(0,3,x+i*2,y-1,2)
  }
  crowns(10,2,4)
  crowns(6,4,2)
  crowns(18,4,2)
  trunk(23,-10) // Last small tree above the eastern edge of the clearing.
  crowns(4,6,1)
  inside(10,2,10,2,8,2)
  inside(6,4,6,4,16)
  // Keep the entire clearing, its native staggered canopy, the stone
  // and all eight flowers, right down to the two-tile exit.
  inside(4,5,4,5,19,12)
  inside(7,17,7,17,14,2)
  crown(7,3)
  for(const x of [4,21]){
   inside(10,5,x,17,2)
   for(let i=0;i<2;i++)crown(x+1+i,4)
  }
  for(const x of [7,9,11,15,17,19]){
   inside(10,5,x,19,2)
   for(let i=0;i<2;i++)crown(x+1+i,6)
  }
  for(let y=4;y<=6;y++)for(const x of [14,15])grass(x,y)
  grass(13,6);grass(16,6)
 }
 const layer=renderTerrain(areas,[[left,top,width,height]],left,top,width,height,{paint})
 layer.x+=x0*16;layer.y+=y0*16
 const view={x:(x0+left)*16,y:(y0+top)*16,w:width*16,h:height*16,contains}
 const flight={...interior,x:(x0+forestX)*16,y:(y0+forestY)*16}
 return {exterior,interior,layer,view,flight,actors:{...exterior,x:x0*16,y:y0*16}}
}

// The original exterior cuts off at the north edge. Extrude its wall
// and the clean summit as a stack of octagonal solids. A fixed camera
// projects (x, depth, height) to (x, depth/2 - height) in native pixels.
// Draw once at startup, in ascending height order, so the water below
// the overhang can animate independently without touching the model.
export function skyPillar(areas){
 const island=areas.find(a=>a.file==='SkyPillar(Exterior)')
 const summit=areas.find(a=>a.file==='SkyPillar_Top')
 const ray=summit.objects.find(o=>o.title==='Rayquaza')
 const width=144,height=336,axis=width/2,base=height-28,roof=252
 const img=Object.assign(document.createElement('canvas'),{width,height})
 const ctx=img.getContext('2d')
 const frame=ctx.createImageData(width,height)
 const pixels=new Uint32Array(frame.data.buffer)
 function texture(a,x,y,w,h){
  const c=Object.assign(document.createElement('canvas'),{width:w,height:h}).getContext('2d')
  c.drawImage(a.img,x,y,w,h,0,0,w,h)
  const data=new Uint32Array(c.getImageData(0,0,w,h).data.buffer)
  return (u,v)=>data[v*w+u]
 }
 const wall=texture(island,192,0,80,96)
 const top=texture(summit,160,48,144,256)
 // Sample the original palettes for the lit and shaded faces.
 const stone=wall(40,0),light=wall(3,0),dark=wall(0,0),outline=wall(20,1)
 const gold=wall(13,92),bronze=wall(10,84),rim=top(0,161)
 const sun=new Map([[stone,light],[light,wall(1,8)],[gold,rim]])
 const shade=new Map([[stone,dark],[light,stone],[gold,bronze],[bronze,stone],[rim,light]])
 function solid(radius,flat,z,h,face,lid){
  for(let i=-radius;i<radius;i++){
   const distance=Math.abs(i+.5)
   const depth=Math.round((radius-Math.max(0,distance-flat))/2)
   const side=distance>flat
   const colors=i<0?sun:shade
   const x=axis+i
   for(let j=0;j<h;j++){
    const color=face(i,j,side)
    pixels[(base+depth-z-j-1)*width+x]=distance>radius-1?outline:
     side?colors.get(color)??color:color
   }
   for(let d=-depth;d<depth;d++){
    pixels[(base+d-z-h)*width+x]=d===-depth?dark:lid(i,d)
   }
  }
 }
 const lip=()=>rim
 // Keep the doorway and front windows at their exact source scale.
 // The narrower sides each have a single recessed window.
 function shaft(i,z,side){
  const x=Math.abs(i+.5)
  const u=side?8+Math.floor((x-34)*32/22):40+i
  const v=z<20&&!side?95-z:(95-z)&31
  if(side&&z<12)return trim(i,z)
  if(side&&x<40)return wall(5-Math.floor(x-34),v)
  if(side&&x>51)return wall(Math.floor(x-51),v)
  return wall(u,v)
 }
 function storey(lo,hi){
  solid(56,34,lo,hi-lo,(i,j,side)=>j+lo>=hi-4?dark:shaft(i,j+lo,side),lip)
 }
 // Gold trim on each projecting ledge comes from the foot of the tower.
 const trim=(i,j)=>wall(8+((i+80)%20),95-j)
 function band(z,r){
  solid(r,36,z,12,trim,lip)
 }
 storey(0,72)
 band(72,60)
 storey(84,168)
 band(168,60)
 storey(180,232)
 band(232,62)
 // Keep whole summit rocks inside the raised rim, leaving a clear
 // patch of original floor beneath the sleeping sprite.
 const rubble=[[-52,-8],[36,-8],[-36,9],[20,9]]
 solid(68,38,244,roof-244,(i,j)=>top((i+68)%16,247-j),(i,d)=>{
  const edge=Math.max(Math.abs(i+.5),Math.abs(d*2+.5),Math.abs(i+.5)+Math.abs(d*2+.5)-38)
  if(edge>66)return dark
  if(edge>60)return rim
  if(edge>57)return light
  if(edge>54&&d<0)return stone
  for(const [u,v] of rubble){
   if(i>=u&&i<u+16&&d>=v&&d<v+16)return top(16+i-u,64+d-v)
  }
  return top(64+((axis+i)%16),48+((d+32)%16))
 })
 // Restore intact sand where the wider foot covers part of two rocks.
 const foot=height-16
 for(const [start,u,v] of [[-56,144,64],[34,288,80]]){
  const sand=texture(island,u,v,16,16)
  for(let row=0;row<16;row++)for(let col=0;col<22;col++){
   const p=(foot+row)*width+axis+start+col
   if(!pixels[p])pixels[p]=sand(col%16,row)
  }
 }
 ctx.putImageData(frame,0,0)
 const x=island.x+232-axis,y=island.y+96-height
 const model={img,x,y,w:width,h:height}
 const view={x:island.x,y,w:island.w,h:island.y+island.h-y}
 // Keep the original object's local coordinates for its pose and sprite
 // visibility settings. Only its origin changes in the regional view.
 const actor={...summit,objects:[ray],x:x+axis-8-ray.x*16,y:y+base-roof+16-ray.y*16}
 function contains(u,v){
  const i=Math.floor(u-x),j=Math.floor(v-y)
  return i>=0&&i<width&&j>=0&&j<height&&pixels[j*width+i]!==0
 }
 return {island,model,actor,view,contains}
}

// The doors are fifty tiles apart. Keep the two short roofs and use a
// fenced walk through the forest between them.
function gate(x,y){
 return (x>=485&&x<490&&y>=60&&y<70)||
  (x>=435&&x<490&&y>=65&&y<70)||
  (x>=435&&x<440&&y>=65&&y<80)
}

// Contours are in world metatiles. Sample on a 2x2 grid so the smallest
// cape has room for both corner pieces, even on a diagonal coast.
const shores=[
 [[-4,38],[10,30],[14,20],[30,14],[42,4],[60,-6],[396,-6],[418,10],[414,20],[438,24],[450,36],[463,34],[477,48],[504,52],[516,66],[536,62],[548,70],[546,77],[472,95],[404,96],[410,110],[400,120],[404,132],[416,140],[447,143],[454,156],[468,166],[466,176],[451,184],[430,179],[410,186],[397,198],[374,209],[357,202],[343,200],[326,192],[318,178],[300,168],[294,160],[279,149],[259,141],[238,143],[230,164],[202,163],[192,176],[185,186],[189,198],[198,206],[202,220],[156,226],[158,208],[168,198],[164,190],[148,188],[136,194],[128,192],[118,200],[130,206],[142,206],[146,216],[146,226],[114,238],[98,243],[38,250],[5,193]],
 [[474,107],[488,117],[493,126],[497,113],[507,118],[514,130],[504,146],[506,156],[495,167],[481,166],[468,158],[454,158],[454,148],[465,145],[475,133],[483,122]],
 [[264,180],[277,188],[283,202],[302,210],[314,224],[303,232],[287,236],[271,231],[258,219],[260,207],[269,203]],
 [[317,216],[326,212],[334,219],[330,225],[320,224]],
 [[463,229],[470,222],[481,226],[490,236],[504,239],[508,248],[512,252],[512,256],[520,259],[518,263],[470,264],[478,250],[479,242]],
 [[464,295],[516,295],[522,305],[511,313],[519,324],[533,329],[531,340],[516,347],[495,336],[489,320],[471,315]],
 [[688,327],[702,328],[717,340],[724,352],[716,367],[698,376],[685,371],[691,356],[702,350],[687,337]],
 [[737,369],[748,363],[762,371],[757,380],[747,382]],
 [[762,190],[757,179],[768,167],[781,162],[792,169],[801,184],[808,213],[776,230],[761,224],[749,212],[755,199]],
 [[247,366],[254,360],[263,364],[264,370],[256,376],[248,372]],
 [[333,325],[340,321],[348,331],[344,337],[334,336]],
 [[26,355],[42,356],[55,353],[61,361],[66,371],[56,378],[39,375],[29,367]],
 [[109,389],[124,385],[139,394],[154,391],[161,399],[137,410],[117,406]],
 [[562,55],[573,48],[583,54],[578,59],[567,59]]
]
function insideShape(poly,x,y){
 let hit=false
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const [u,v]=poly[i],[s,t]=poly[j]
  if((v>y)!=(t>y)&&x<(s-u)*(y-v)/(t-v)+u)hit=!hit
 }
 return hit
}
const shapes=shores.map(poly=>{
 const xs=poly.map(p=>p[0]),ys=poly.map(p=>p[1])
 const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys)
 return (x,y)=>x>=l&&x<=r&&y>=t&&y<=b&&insideShape(poly,x,y)
})
const wave=(x,y)=>Math.sin(x*.17+y*.09)+Math.sin(y*.28-x*.11)+.6*Math.cos(x*.31+y*.22)
function dry(x,y){
 // The Route 114 headland shelters the valley. Keep the tidal bay
 // connected westward, with no change in level at the river mouth.
 if(y>=-16&&y<0&&x<50)return x>=westBluff(y)&&!(y<-14&&x>=48)
 if(x>=6&&x<18&&y>=32&&y<38)return true
 if(x>=6&&x<40&&y>=0&&y<38){
  if(y>=26&&y<30)return x>=(y<28?26:28)
  if(y<26)return x>=westBluff(y)
  return x>=[32,30,28,20][(y-30)>>1]
 }
 // The two woods north of Route 102 enclose a clearing, not an inlet.
 if(x>=94&&x<122&&y>=228&&y<=244)return true
 if(y<0){
  // Headland around the raised source of Route 119.
  if(x>=258&&x<318){
   const coast=x<276?-18+Math.max(0,266-x):
    Math.min(-12,-34+Math.max(290-x,0,Math.round(1.5*(x-298))))
   if(y>=coast)return true
  }
  // Room for the seven steps at the east edge of the Safari Zone.
  if(x>=526&&x<534&&y>=-28&&y<-16)return true
  // Let the new northern margin follow the ridges instead of a straight cut.
  const western=-13-4*Math.sin(x*.057)-3*Math.cos(x*.17)-Math.max(0,7-Math.abs(x-165)/6)
  const ridge=-32+2*Math.cos(x*.14)+Math.max(0,Math.abs(x-464)-56)*.56
  const coast=Math.min(western,ridge)
  return y>=coast&&x>=36-y*.8&&x<534+Math.round(wave(x,y)*2)
 }
 if(y<70&&x>=392&&x<538)return x<534+Math.round(wave(x,y)*2)

 if(x>=798&&y>=178&&y<180)return true
 if(x>=238&&x<280&&y<119)return true
 if(x>=290&&x<460&&y>=151&&y<165)return true
 if(x>=406&&x<416&&y>=138&&y<140)return true
 if(x>=407&&x<460&&y>=97&&y<140)return false
 if(x>=460&&x<480&&y>=100&&y<110)return false
 if(x>=136&&x<174&&y>=210&&y<228)return x<146||x>=158
 if(x>=194&&x<202&&y>=218&&y<226)return true
 if(x>=194&&x<202&&y>=165&&y<217)return false
 if(x<40&&y>=32&&y<44)return x>=(y<34?6:y<36?4:0)
 if(x>=510&&x<560&&y>=52&&y<74){
  // Leave the inlet between Lilycove and the headland open.
  if(x>=542)return false
  return x<518&&y>=60
 }
 if(x>=254&&x<277&&y>=119&&y<144){
  const center=y>130?264:y>126?266:268
  return y<122||Math.abs(x-center)>3
 }
 if(x>=24&&x<60&&y>=358&&y<=364)return x>=26
 // Beach corners also sample the reserved town. Its west edge is
 // solid ground, including the corner where Route 106 meets the town.
 if(x>=60&&x<64&&y>=358&&y<372)return true
 if(x>=50&&x<80&&y>=372&&y<390){
  // Carry the sand under the last line of palms, curling toward the gym.
  const limit=x<54?381:x<58?383:x<62?385:x<70?387:x<74?385:383
  return y<=limit
 }
 if(x>=40&&x<80&&y<10)return true
 if(x>=462&&x<472&&y>=151&&y<162)return true
 if(x>=460&&x<466&&y>=146&&y<162)return true
 return shapes.some(test=>test(x,y))
}

// Ridges around Meteor Falls, Mt. Chimney, Rusturf and the eastern divide.
const ridges=[[50,74,31,34],[73,84,29,25],[91,54,14,24],[140,42,37,23],
 [162,46,19,32],[114,112,32,15],[136,126,17,14],[156,92,21,13],
 [196,93,15,34],[235,67,25,76],[254,24,14,26],[269,82,13,16],
 [327,56,10,26],[351,80,11,26],[377,103,22,10],[427,29,13,17],
 [168,221,22,12],[196,220,17,14],[484,256,26,10],[494,298,23,11],
 [776,198,22,30],[792,179,15,9]]
function relief(x,y){
 let h=0
 for(const [u,v,w,d] of ridges){
  if(Math.abs(x-u)>w+6||Math.abs(y-v)>d+6)continue
  h=Math.max(h,Math.min(w,d)*(1-Math.hypot((x-u)/w,(y-v)/d))+wave(x,y)*1.7)
 }
 return h>0?1+Math.floor(h/7):0
}

// The front gate and the southern half of the pond are in Route 117.
// Carry its fence north and step around the foot of Route 111's cliff.
const yardWest=171,yardNorth=123,yardEast=196,yardBend=138,yardSouth=145
function paintDayCare(stamp){
 const put=(u,v,x,y,w,h)=>stamp('Route117',u,v,x,y,w,h)
 for(let y=yardNorth;y<140;y++){
  for(let x=yardWest;x<=(y<yardBend?yardEast:199);x++)put(38,0,x,y)
 }
 stamp('MauvilleCity',25,2,yardWest,yardNorth)
 for(let x=yardWest+1;x<yardEast;x++)put(32,5,x,yardNorth)
 put(31,1,yardEast,yardNorth)
 for(let y=yardNorth+1;y<140;y++){
  put(31,2,yardWest,y)
  if(y<yardBend)put(31,2,yardEast,y)
 }
 put(31,5,yardEast,yardBend)
 for(let x=yardEast+1;x<200;x++)put(32,5,x,yardBend)

 // Each row spans an inclusive run of metatiles. Choose from Emerald's
 // nine corners, edges and center according to the adjacent rows.
 function patch(y,rows,tiles,open=false){
  const inside=(x,i)=>i===rows.length?open:!!rows[i]&&x>=rows[i][0]&&x<=rows[i][1]
  rows.forEach(([l,r],i)=>{
   for(let x=l;x<=r;x++){
    const row=!inside(x,i-1)?0:!inside(x,i+1)?2:1
    const [u,v,file='Route117']=tiles[3*row+(x===l?0:x===r?2:1)]
    stamp(file,u,v,x,y+i)
   }
  })
 }
 const bank=[[42,3],[7,57,'Route120'],[5,23,'Route120'],[43,0],[44,0],[46,0],[42,4],[43,4],[44,4]]
 patch(126,[[187,190],[186,191],[186,192],[187,192],[188,190]],bank)
 patch(137,[[184,186],[183,186],[183,186]],bank,true)

 // Repeat the red-roofed shelter and curve a dirt path toward the gate.
 put(50,2,174,126,4,4)
 const dirt=[[35,7],[36,7],[49,7],[33,13],[36,8],[35,11],[30,11],[31,11],[37,9]]
 patch(130,[[175,178],[175,181],[177,184],[180,186],[183,187],[185,188],[187,189],[188,189],[188,189]],dirt)
 for(let x=172;x<=177;x++)put(38,1,x,139)
 for(const [x,y] of [[172,124],[173,124],[178,124],[183,124],[194,129],[178,137],[195,136]])put(38,1,x,y,1,2)
 for(const [x,y] of [[181,124],[193,124],[172,131],[174,132],[193,134]]){
  // The next tree's leaf tips are part of Route 101's stacked trunk.
  stamp('Route101',2,8,x,y,2,2)
  stamp('Route101',2,1,x,y+2,2,1)
 }
 const grass=[[179,127,3,2],[182,128,2,1],[180,129,2,1],
  [193,132,3,2],[194,131,2,1],[173,136,4,2],[175,135,2,1],[180,138,2,2],
  [181,137,2,1],[190,135,1,2],[191,136,1,1]]
 for(const [x,y,w,h] of grass){
  for(let i=0;i<w;i++)for(let j=0;j<h;j++)put(40,0,x+i,y+j)
 }
 const flowers=[[173,128],[173,129],[174,130],[178,129],[178,128],[179,126],[183,129],[184,127],[185,127],
  [186,125],[190,125],[191,125],[193,128],[193,129],[187,130],[186,131],[188,131],[190,131],
  [174,135],[177,136],[179,138],[182,136],[182,138],[190,137],[192,136],[192,134],[194,137],
  [193,138],[191,138],[187,132],[173,135],[182,130],[190,134],[178,133],[179,133],[183,135],[184,135],[187,138],[186,136]]
 for(const [x,y] of flowers)put((x+y)%3?39:51,0,x,y)
}

export function dayCare(areas,surface){
 const route=areas.find(a=>a.file==='Route117')
 // Only the two joints cross into the original maps. Rebuild their
 // animation patches along with the filled view, leaving raw maps intact.
 for(const [a,x,y,first] of [[route,31,0,2],[areas.find(a=>a.file==='Route111'),0,138,1]]){
  const w=a.w/16,h=a.h/16
  function paint({tile}){
   tile(a.file,0,0,0,0,w,h)
   tile(route.file,31,first,x,y)
   tile(route.file,31,2,x,y+1)
  }
  const layer=renderTerrain([route,a],[[0,0,w,h]],0,0,w,h,{paint,contains:()=>true})
  surface.set(a,{...a,img:layer.img,patches:layer.patches})
 }
 // Keep the original event coordinates for the movement lookup. These
 // three events only turn or step in place. Each copy has its own clock.
 function guest(file,u,v,x,y){
  const motionSource=areas.find(a=>a.file===file)
  const o=motionSource.objects.find(o=>o.kind==='pokemon'&&o.x===u&&o.y===v)
  return {motionSource,x:(x-u)*16,y:(y-v)*16,objects:[{...o,ordinary:true,opening:true}]}
 }
 const actors=[guest('FallarborTown',8,12,185,130),guest('MtChimney-Peak',30,5,179,131),guest('Route109',32,6,192,135)]
 const area={file:'DayCare',name:'Pokémon Day Care',key:route.key,
  x:yardWest*16,y:yardNorth*16,w:(200-yardWest)*16+8,h:(yardSouth+1-yardNorth)*16,
  contains(u,v){
   return v>=this.y&&v<this.y+this.h&&u>=this.x&&u<(v<yardBend*16?yardEast*16+8:this.x+this.w)
  }}
 return {area,actors,route}
}

// The headland ends at Route 114's river. Follow the bend into Route 113
// on the east so the ash trees meet the field above the glass workshop.
const fallarbor=(x,y)=>y>=0?x>=8&&x<40&&y<30:x>=16&&x<(y<-4?127:129)&&y>=-16

// The gray soil continues from the plateau to the east end of Route 113.
// Only the dry land changes. Keep the route's pink ridge and the surf.
const ashCoast=(x,y)=>y<0&&x>=127&&x<200
const plateau=(x,y,z)=>fallarbor(x,y)||(ashCoast(x,y)&&!z)

function fallarborPlateau(at,altitude,north){
 const ground=new Map(),trees=new Set()
 const key=(x,y)=>256*y+x
 const put=(x,y,u,v,name='Route114')=>ground.set(key(x,y),[name,u,v])
 const field=(x,y)=>at(x,y)>2&&plateau(x,y,altitude(x,y))

 // Continue the red cliffs where Route 114 and the town meet the atlas.
 // Each row follows the original crest, lit edges, wall and bottom trim.
 const pieces={
  '+':[16,0],'-':[17,0],'*':[14,0,'FallarborTown'],'[':[16,1],']':[21,0],
  '<':[17,1],'=':[18,1],'|':[19,0],'>':[19,1],'_':[8,5],'a':[13,1,'FallarborTown'],
  'r':[13,2,'FallarborTown'],'^':[21,2],'t':[28,6]
 }
 function wall(x,y,rows){
  rows.forEach((row,j)=>{
   for(let i=0;i<row.length;i++)if(row[i]!==' ')put(x+i,y+j,...pieces[row[i]])
  })
 }
 wall(58,-3,['+--*','[||]','[||]'])
 wall(104,-7,[
  '+---------*',
  '[<========a',
  '[|<======a|',
  '[>======a||',
  ' ______[|||',
  '       [|||',
  '       [|||'
 ])

 // Route 113's narrow side ledge runs from the beach to its pale ridge.
 for(let y=-12;y<=-7;y++)put(126,y,55,y===-12?2:3,'Route113')
 // Repeat the same side ledge where the ash meets Route 111's evergreens.
 for(let y=-6;y<0;y++)put(199,y,55,y===-6?2:3,'Route113')
 // Single rocks and pebbles among the drifts. Reserve them before the
 // groves so both halves of a crown always have room.
 for(const [x,y,u,v] of [[137,-11,87,0],[138,-11,57,2],[151,-11,71,2],
  [146,-21,57,2],[167,-14,71,2],[180,-11,57,2],[194,-8,87,0],
  [158,-6,57,2],[159,-6,87,0],[187,-3,71,2],[197,-5,57,2]])
  put(x,y,u,v,'Route113')
 // Tree origins alternate by one tile each row. Overlapping crowns use
 // Emerald's interior pieces, while exposed halves include their shadows.
 function plant(x,y){
  if(y<0&&x<39)return // The western terraces have their own groves.
  if((x+y)&1)return
  for(let j=0;j<2;j++)for(let i=0;i<2;i++)
   if(!field(x+i,y+j)||ground.has(key(x+i,y+j)))return
  trees.add(key(x,y))
 }
 for(const [cx,cy,w,h] of [
  [31,12,4,2],[28,14,2,2],[39,3,4,4],[42,-2,6,4],[47,-7,4,5],[50,-2,6,4],
  [53,-5,6,3],[63,-6,4,3],[68,-7,6,4],[74,-8,4,2],
  [78,-5,5,4],[83,-4,5,3],[92,-2,5,2],[99,-3,4,4],
  [108,-10,5,3],[114,-11,6,4],[118,-6,5,5],[122,-2,7,4],[120,-10,6,5],
  // Stagger the groves around the high ridge. Leave open pockets of ash
  // grass like those on the way to the glass workshop.
  [131,-11,5,3],[138,-14,5,3],[144,-18,4,3],[150,-18,3,4],
  [156,-16,5,3],[164,-12,4,3],[173,-12,5,2],[184,-11,6,4],
  [192,-7,4,3],[196,-4,3,3],[133,-3,6,2],[147,-2,6,2],
  [153,-4,4,3],[164,-2,6,2],[181,-3,5,2],[190,-2,5,2]
 ]){
  for(let y=cy-h;y<=cy+h;y++)for(let x=cx-w;x<=cx+w;x++)
   if(((x-cx)/w)**2+((y-cy)/h)**2<=1)plant(x,y)
 }
 for(const [x,y] of [[34,6],[34,8],[33,9],[32,10],[34,10],[54,-2],
  [57,-3],[72,-4],[76,-2],[90,-2],[101,-1],[108,-2],[106,-2],[107,-1]])plant(x,y)
 for(let x=39;x<=53;x+=2)trees.add(key(x,-1))
 for(let y=1;y<=5;y+=2)trees.add(key(39,y))
 // The source's top row includes the bottoms of trees rooted one row north.
 for(let x=117;x<=185;x+=2)trees.add(key(x,-1))
 // The original forests continue on the other side of the map boundary.
 for(let x=40;x<=54;x+=2)trees.add(key(x,0))
 for(let y=0;y<6;y+=2)trees.add(key(40,y))
 // Small sprouts in the open dust, using the same sparse cover as town.
 for(const [x,y] of [[36,14],[58,-5],[68,-2],[69,-2],[71,-1],[101,-6],[104,-1],[110,-1]])
  put(x,y,23,8)
 // Ash-covered grass on the open ground, clear of the ledges and tree roots.
 const drifts=[[145,-13,5,2],[149,-14,4,2],[160,-12,3,2],[169,-11,3,2],
  [178,-12,3,2],[158,-4,3,1.5],[193,-4,2,1.5]]
 for(let y=north;y<30;y++)for(let x=8;x<200;x++){
  if(!field(x,y))continue
  const p=key(x,y)
  const gray=x>=115
  const upper=trees.has(p)||trees.has(p-1)
  const lower=trees.has(p-256)||trees.has(p-257)
  if(upper&&lower){
   if(gray)put(x,y,18-(x&1),y&1,'Route113')
   else put(x,y,x&1,y&1)
  }else if(upper){
   if(gray)put(x,y,trees.has(p)?16:76,trees.has(p)?0:1,'Route113')
   else put(x,y,trees.has(p)?0:1,14,'Route113')
  }else if(lower){
   if(gray)put(x,y,trees.has(p-256)?16:76,trees.has(p-256)?1:0,'Route113')
   else put(x,y,trees.has(p-256)?6:7,1)
  }else if(!ground.has(p)){
   if(gray){
    const tall=drifts.some(([u,v,w,h])=>((x-u)/w)**2+((y-v)/h)**2<=1)
    if(tall)put(x,y,43,2,'Route113')
    else put(x,y,21,5,'Route113')
   }else put(x,y,22,0)
  }
 }
 return (tile,x,y)=>{
  tile(...ground.get(key(x,y)),x,y)
  // Reassemble the 0x304 inside corner from the foot and side trims.
  if(x===111&&y===-3){
   tile('Route114',8,5,x,y,.5,.5)
   tile('Route114',19.5,3,x+.5,y,.5,.5)
  }
 }
}

// Flat floodplain beyond the original waterfall. The last rows
// widen into the tidal bay instead of crossing a second cliff.
function westBluff(y){
 return [40,34,30,26,24,22,20,18,16,16,14,14,12,12,12,12,12,12,14,14,16][(y+16)>>1]
}

// Each shelf is bounded by the same contour on both sides. The west
// end dies out on flat ground. At x=40 the five shelves meet the five
// courses of Route 114 rock between its lip (7) and its foot (12).
const ashContours=[
 [[22,4],[25,0],[27,-5],[30,-8]],
 [[27,4],[28,2],[29,-2],[31,-3],[32,-6]],
 [[30,5],[31,2],[32,1],[33,-1],[34,-4]],
 [[33,5],[34,3],[35,1],[36,-2]],
 [[36,5],[37,3],[38,0]]
]
export function ridgeHeight(x,y){
 if(y>12)return 0
 let height=0
 for(const line of ashContours){
  if(line.some(([start,top])=>x>=start&&y>=top))height++
 }
 return height
}

function paintWestRidge(tile,ledge){
 for(let x=21;x<40;x++){
  const height=ridgeHeight(x,12)
  const crest=12-height
  // The northern grove owns the last column above Route 114.
  for(let y=x===39?0:-10;y<crest;y++){
   const h=ridgeHeight(x,y)
   if(ridgeHeight(x+1,y+1)>h)ledge(x,y,(u,v)=>ridgeHeight(u,v)>h?3:0)
  }
  if(!height)continue
  const rise=height-ridgeHeight(x-1,12)
  tile('Route114',rise?16:17,0,x,crest)
  for(let j=1;j<=height;j++){
   // Follow the original vertical trim through its bend into the lower lip.
   if(rise&&j<=rise+1)tile('Route114',4,7+j-rise,x,crest+j)
   else tile('Route114',18,1,x,crest+j)
  }
 }
}

function addWestWater(stamp){
 const put=(u,v,x,y,w=1,h=1)=>stamp('Route114',u,v,x,y,w,h)
 const tree=(x,y)=>{
  stamp('Route113',0,14,x,y,2,1)
  put(6,1,x,y+1,2,1)
 }
 for(let y=0;y<26;y++){
  for(let x=westBluff(y)+4;x<40;x++){
   put(22,0,x,y)
  }
 }
 // Root the staggered grove on the upper shelf. Include the first
 // northern tree so the seam uses the same interior tiles as Route 114.
 const grove=[[39,-1],[38,0],[39,1],[38,2],[37,3],[39,3],[38,4],[39,5]]
 for(let y=0;y<=6;y++)for(let x=37;x<40;x++){
  const crown=grove.find(([u,v])=>v===y&&x>=u&&x<u+2)
  const root=grove.find(([u,v])=>v===y-1&&x>=u&&x<u+2)
  if(crown&&root)put(x&1,y&1,x,y)
  else if(crown)stamp('Route113',x-crown[0],14,x,y,1,1)
  else if(root)put(6+x-root[0],1,x,y)
 }
 for(const [x,y] of [[30,5],[23,6],[20,1],[22,0],[27,5],[29,-2],[31,2],[27,-5],[34,-11],[36,-11],[38,-12],[40,-12],[42,-13],[45,-13],[24,-3],[19,9],[17,10],
   [22,9],[24,9],[33,6],
   [16,12],[18,13],[15,15],[17,16],[15,18],[18,19],[17,21],[21,13],[23,13],[27,14],
   [29,13],[35,13],[37,14],[32,20],[30,22],[27,23],[30,24]])tree(x,y)
 const channel=[[30,34],[26,39],[25,39],[24,39],[23,31],[22,29],
  [21,28],[21,27],[21,26],[21,25],[20,25]]
 channel.forEach(([left,right],i)=>{
  const y=15+i
  const [pl,pr]=channel[i-1]??[40,0]
  const [,nr]=channel[i+1]??[0,28]
  for(let x=left;x<=right;x++){
   const north=x<pl||x>pr,south=x>nr
   if(north)put(...(x===left?[9,5]:x===right&&x<39?[18,5]:[0,16]),x,y)
   else if(south)put(x===right&&x<39?12:0,x===right&&x<39?9:17,x,y)
   else if(x===left)put(9,6,x,y)
   else if(x===right&&x<39)put(12,9,x,y)
   else if(x===pl&&x>left)put(8,16,x,y)
   else if(x===pr&&x<right)put(12,17,x,y)
   else put(0,17,x,y)
  }
 })
 put(1,17,27,17,2,2)
 // Let the ash forest follow the high bank without crossing the crest.
 for(const [x,y] of [[20,15],[23,15],[25,14],[32,13],[32,22],[34,23]])tree(x,y)
 // The mouth shares the ocean animation all the way to the open bay.
 for(let y=26;y<=27;y++)for(let x=16;x<=25;x++)put(0,17,x,y)
 // Carry the eastern bank into Meteor Falls.
 for(let y=20;y<=29;y++){
  const left=y<26?37:36
  put(y===20?22:33,y===20?38:32,left,y)
  for(let x=left+1;x<40;x++)put(0,23,x,y)
 }
 put(7,34,38,20)
 put(7,34,39,20)
 put(37,26,36,26)
}

// Route 119 drops eight tiles to the south. The same high pool feeds
// a single eight-tile fall to the north coast.
function northMouth(levels,index){
 // West and east shore of the tidal inlet, ending just above the bend.
 const inlet=[[262,277],[263,277],[266,277],[267,277],[268,277],
  [269,277],[270,277],[270,276],[271,276],[271,276],[272,276],[272,276]]
 for(const [j,[west,east]] of inlet.entries()){
  const y=j-18
  for(let x=west+1;x<east;x++)levels[index(x,y)]=0
 }
}

function addHeadwaters(stamp){
 const put=(u,v,x,y,w=1,h=1)=>stamp('Route119',u,v,x,y,w,h)
 // Route 119 cliff faces, banks and shallow turns. Spaces preserve the
 // waterfall and the underlying coastline.
 const tiles={
  '=':[13,1],'(':[12,1],')':[19,14],
  '#':[13,25],X:[14,26],_:[12,27],T:[18,81],C:[18,82],B:[19,4],
  '<':[15,0],'>':[18,0],'~':[16,0],'[':[15,1],']':[18,14],
  // J ends on grass. The low bank runs from h to m, with d straight
  // across and l at the bend into the eastern channel.
  J:[15,22],h:[34,59],d:[7,16],l:[16,21],m:[17,21],
  a:[16,31],s:[17,31],v:[21,38],u:[17,30],w:[19,30],g:[7,3],b:[20,31],t:[19,31]
 }
 function rows(y,lines){
  for(const [x,line] of lines){
   for(let i=0;i<line.length;i++)if(line[i]!==' ')put(...tiles[line[i]],x+i,y)
   y++
  }
 }
 rows(-25,[
  [290,'avvvvb'],
  [288,'avs~~~~tb'],
  [288,'u~~~~~~~w'],
  [286,'avs~~~~~~~tb'],
  [286,'u~~~~~~~~~~w'],
  [285,'as~~~~~~~~~~tb'],
  [285,'u~~~~~~~~~~~~w'],
  [283,'avs~~~~~~hdlu~~w'],
  [283,'u~~~~~~hdgggu~~w'],
  [282,'as~~~~~~wggggu~~w'],
  [282,'u~~~~~~~wggggu~~w']
 ])
 // The eastern channel stays level with the upper lake into Route 119.
 // Cap the exposed ends where the low banks become tall rock walls.
 put(7,13,295,-14)
 put(16,0,296,-14,2)
 stamp('Route109',2,13,298,-14)
 for(let y=-13;y<0;y++)rows(y,[[295,'<~~>']])
 // Keep both outer edges, the crest and spray of Ever Grande. Skip
 // three middle columns and one repeat row to match the eight-tile drop.
 const falls=(u,v,x,y,w,h)=>stamp('EverGrandeCity',u,v,x,y,w,h)
 for(const [v,y,h] of [[60,-14,2],[63,-12,6]]){
  falls(15,v,282,y,5,h)
  falls(23,v,287,y,4,h)
 }
 rows(-14,[
  [279,'###         ####'],
  [279,'XXX         XXXX'],
  [279,'XXX         XXXX'],
  [279,'XXX         XXXX'],
  [279,'TXX         XXX_'],
  [279,'CTX         XTTg'],
  [279,'CC(         )CCg'],
  [279,'BB<         >BBg'],
  [272,'m~~~  ===[         ]=Jg'],
  [272,'dm~~~~~~~~         ~hdg'],
  [273,'dm~~~~~~~~~~~~~~~~~wgg'],
  [274,'ddm~~~~~~~~~~hdddddg'],
  [276,'dddddddddddgg']
 ])
 // Carry the sand-backed cliff to the same row as the rock below the
 // trees. The two half-tile corners close the surf on either shore.
 stamp('Route109',30,35,272.5,-6.5,.5,.5)
 stamp('Route109',24.5,32,276,-7,1,2)
 stamp('Route118',28,4,277,-7,1,2)
 stamp('Route109',26.5,35,276,-5,1.5,.5)
 stamp('Route109',30,35,277.5,-5,.5,.5)
 falls(15,69,282,-6,9,2)
 for(const [x,y,bottom] of [[291,-16,-15],[292,-16,-15],[293,-17,-15],[294,-17,-15],[278,-11,-7]]){
  stamp('Route103',51,5,x,y)
  for(let i=y+1;i<bottom;i++)stamp('Route103',51,6,x,i)
  stamp('Route103',63,5,x,bottom)
 }
 for(const [x,y] of [[294,-26],[295,-27],[284,-21],[294,-8],[293,-3],[292,-2]])put(17,82,x,y)
 put(23,98,286,-20,2,2)
 stamp('Route114',1,17,294,-22,2,2)
}

function addRiver(stamp){
 const bank=(u,v,x,y)=>stamp('Route119',u,v,x,y)
 const beach=(u,v,x,y)=>stamp('Route118',u,v,x,y)
 const sea=(x,y)=>bank(16,0,x,y)
 addHeadwaters(stamp)
 for(const [x,y] of [[264,-20],[269,-18],[274,-16],[270,-24],[311,-26]])
  stamp('Route118',24,3,x,y,2,2)
 // Continue the western arm through forest, stepping down onto sand.
 for(let x=271;x<280;x++){
  if(x<=275)stamp('Route103',51,5,x,109)
  bank(12,0,x,110)
 }
 for(let x=269;x<=270;x++)bank(12,0,x,113)
 bank(12,1,271,111)
 for(let x=272;x<280;x++){
  bank(13,1,x,111)
  if(x>=276)bank(11,15,x,114)
 }
 for(let y=112;y<119;y++){
  const left=y<115?271:y<118?269:267
  const right=y<114?280:y<116?275:274
  for(let x=left+1;x<right;x++)sea(x,y)
  if(y===114||y===116)stamp('Route109',2,13,right,y)
  else if(y>=114)bank(18,0,right,y)
  if(y===114||y===117){
   bank(12,1,left-2,y)
   bank(13,1,left-1,y)
   bank(15,1,left,y)
  }else bank(15,0,left,y)
 }
 // The short eastern bank ends one row above this tree.
 stamp('Route103',51,5,275,116)
 // Follow the stepped sand shelf at Route 119 (13,102). End the tall
 // wall on its sand-backed foot and continue the low ledge half a
 // tile farther west. The surf turns half a tile below the last row.
 stamp('Route119',12,1,264.5,119,2.5,1)
 bank(13,103,267,119)
 bank(14,102,268,119)
 beach(20,2,264,120)
 for(let x=265;x<=267;x++)beach(21,0,x,120)
 beach(22,0,268,120)
 stamp('Route118',22,0,268,121,1,.5)
 // Use only the curved foam from the half-row offset. Open water
 // must remain on the alternating 8px grid of the wider channel.
 stamp('Route118',22,3,268,121.5,.5,.5)
 stamp('Route109',2.5,.5,268.5,121.5,.5,.5)
 stamp('Route109',2,0,268,122,1,.5)
 for(let y=119;y<=121;y++)for(let x=269;x<=271;x++)sea(x,y)

 // Return to the lit, low bank on the east. Route 109's half-tile
 // sand offsets put the foam on the same column as the beach below.
 stamp('Route109',26.5,28,272,119,2,1)
 for(let y=119;y<=122;y++)beach(29,0,274,y)
 for(let y=120;y<=122;y++)stamp('Route109',24.5,32,272,y,2,1)

 // At the Route 118 border the native surf starts half a tile in.
 // Cap both diagonals before the original trees and banks take over.
 for(let y=137;y<=139;y++){
  const k=y-137
  stamp('Route109',29,28,260+k,y,1,.5)
  if(k)stamp('Route109',27,28,259.5+k,y,.5,.5)
  if(k<2)stamp('Route109',26,28,267-k,y,1,.5)
 }
 stamp('Route109',27,28,267,138,.5,.5)
 // The inner and outer corners of the surf meet half a tile above the ledge.
 for(const k of [0,1]){
  stamp('Route109',29,29,260+k,137.5+k,.5,.5)
  stamp('Route109',29,28,260.5+k,137.5+k,1,.5)
 }
 stamp('MossdeepCity',46,7,258,137,.5,.5)
 stamp('MossdeepCity',52,4,258.5,137,1,.5)
 stamp('Route118',19,5,259.5,137,.5,.5)
 stamp('LittlerootTown',10,0,258,137.5,1.5,.5)
 stamp('Route118',5.5,.5,259.5,137.5,.5,.5)
 stamp('MossdeepCity',46,7,259.5,138,.5,.5)
 stamp('MossdeepCity',52,4,260,138,.5,.5)
 stamp('Route118',19,5,260.5,138,.5,.5)
 stamp('Route118',5,0,260,138.5,1,.5)
 stamp('Route103',51,5,258,138)
 stamp('Route103',51,5,259,138)
 stamp('Route118',29,0,269.5,137,.5,1)
 stamp('Route118',21,0,269,137,.5,1)
 stamp('Route118',0,0,270,137)
 stamp('MossdeepCity',72.5,8,269.5,138,.5,.5)
 stamp('Route106',40.5,12,269,138,.5,.5,false)
}

function addEastWater(stamp){
 const zone=(u,v,x,y,w,h)=>stamp('SafariZone',u,v,x,y,w,h)
 const sea=(x,y)=>stamp('Route109',2,0,x,y)
 // Finish the half crowns at the edges of both banks of the stream.
 zone(118,30,524,10,1,14)
 for(let y=10;y<=15;y++)zone(107,51,525,y)
 zone(108,58,524,24)
 zone(113,58,525,23,2,1)
 zone(117,63,525,24,2,1)
 zone(111,61,525,22,2,1)
 zone(113,64,524,25,2,1)
 zone(110,63,526,25)
 zone(114,46,524,26,2,1)
 zone(112,68,526,26)
 zone(118,47,524,27,2,.5)
 stamp('MossdeepCity',72.5,8,526,27,.5,.5)
 // Lower outlet and flaring mouth. Route 109's two shore corners
 // begin at 8px offsets, keeping their original animation quadrants.
 zone(108,58,524,36)
 zone(118,57,524,37,1,7)
 zone(118,65,524,45,1,13)
 for(let x=524;x<=529;x++)zone(113,64,x,44)
 for(const x of [527,528,529,532,533])sea(x,45)
 for(let x=531;x<=533;x++)sea(x,44)
 zone(108,45,530,43)
 zone(108,46,530,44)
 zone(113,64,531,43)
 stamp('Route109',29.5,35,532,43,1,.5)
 stamp('Route109',2,.5,532,43.5,1,.5)
 sea(533,43)
 stamp('Route109',28.5,28,533,46)
 // Close the last half of the palm-side surf and the opposite rock.
 stamp('Route109',29.5,35,533,42.5,1,.5)
 stamp('Route109',27,28,532.5,46,.5,.5)
 stamp('Route119',15.5,1.5,531.5,43,.5,.5)
 zone(113,65,525,45,2,2)
 zone(117,63,525,47,2,1)
 zone(113,65,530,45,2,2)
 for(let x=527;x<=529;x++)zone(112,71,x,46)
 // The last right half ends against grass. Leave space for the
 // next crown one column to the east, rather than half an extra trunk.
 stamp('Route101',11,0,525,51)
 for(let y=52;y<=56;y++)zone(107,51,525,y)
 stamp('Route101',11,0,525,57)
}

// Complete the water cutouts in the generated land only. All source
// coordinates refer to intact, unflipped Emerald metatiles.
const centralSeam=(x,y)=>
 (x>=366&&x<398&&y>=100&&y<(x<379?108:105))||
 (x>=246&&x<254&&y>=136&&y<140)||
 (x>=258&&x<271&&y>=137&&y<140)
function paintCentral(tile,x,y){
 const stamp=(route,u,v)=>tile('Route'+route,u,v,x,y)
 if(y<110){
  // Route 120 lake. Close the irregular southern shore with the water
  // and cliff tiles found beside the northern bridge on this route.
  const bank=x<=372?100:x<=374?101:x<=376?102:x<=380?103:x<390?104:x<393?103:x<396?102:x<397?101:100
  const west=[372,374,376,380].includes(x),east=[390,393,396,397].includes(x)
  if(x===370&&y===100)stamp(110,34,23)
  else if(x===371&&y===100)stamp(110,37,23)
  else if(x<372)stamp(120,19,21)
  else if(y<bank)stamp(120,11,13)
  // Each sloped crest continues into a matching lower half.
  else if(y===bank)stamp(120,west?20:east?18:19,20)
  else if(y===bank+1&&(west||east))stamp(120,west?20:18,21)
  else stamp(120,19,21)
 }else if(x<254){
  // Route 118's bluff continues north past the source rectangle.
  if(y<=137)stamp(110,x===246?35:x===253?38:36,y-118)
  else if(y===138&&x>=247&&x<253)stamp(110,x===247?34:x===252?37:35,21)
  else stamp(118,x-240,0)
 }else{
  // Match the exact channel width at Route 118. Reuse its native surf
  // cells so the game timer carries the foam across the join.
  const shift=y-137
  const left=259+shift,right=267-Math.min(1,shift)
  if(x<left-1||x>right+3)stamp(118,0,0)
  else if(x===left-1||x===right+3)stamp(118,x===left-1?5:29,0)
  else if(x===left||x>right)stamp(118,21,0)
  else if(x===left+1||x===right)stamp(118,x===left+1?22:26,0)
  else stamp(118,23,0)
 }
}

// Use the landing as the origin for the forest, cliffs and eastern reef.
// The PokéNav doesn't give Faraway Island a position on the mainland map.
export function farawayIsland(areas,surface){
 const entrance=areas.find(a=>a.file==='FarawayIsland_Entrance')
 const forest=areas.find(a=>a.file==='FarawayIsland_Interior')
 const ax=entrance.x/16,ay=entrance.y/16
 const x0=ax+3,y0=ay-26
 const actor={...forest,x:x0*16,y:y0*16}
 const whole={x:(ax-6)*16,y:(ay-34)*16,w:46*16,h:80*16}
 const shore=[[0,0],[-2,-5],[-2,-9],[-6,-14],[-4,-22],[0,-25],[0,-28],[6,-30],[14,-34],[22,-32],[27,-32],[34,-30],[38,-21],[38,-16],[39,-13],[36,-8],[34,-3],[34,0]]
 function onCoast(x,y){
  const u=x-ax,v=y-ay
  return u>=-6&&u<40&&v>=-34&&v<0&&insideShape(shore,(u&~1)+1,(v&~1)+1)
 }
 const view={x:actor.x+3*16,y:actor.y+3*16,w:22*16,h:20*16,
  contains(u,v){
   return onCoast(Math.floor(u/16),Math.floor(v/16))
  }}
 // Inclusive grass spans in entrance coordinates, from the forest exit
 // (12–13,19) to the entrance warp (22–23,7). End trees above each bend
 // with a trunk and start new trees below it with a complete crown.
 const path=[
  [15,16],[15,16],[15,18],[15,19],[18,22],[19,23],[22,23],[22,23],
  [22,23],[22,25],[22,26],[24,26],[24,26],[22,26],[22,25],[22,23],[22,23]
 ]
 function trail(put,start,end){
  for(let i=start;i<end;i++){
   const [l,r]=path[i],y=i-8
   for(let x=l;x<=r;x++){
    put(9,1,x,y)
    if(i&&(x<path[i-1][0]||x>path[i-1][1]))put(9,0,x,y-1)
    if(i+1<path.length&&(x<path[i+1][0]||x>path[i+1][1]))put(11,3,x,y+1)
   }
  }
 }
 function paint(stamp){
  const put=(u,v,x,y,w=1,h=1)=>stamp(forest.file,u,v,x0+x,y0+y,w,h)
  // Carry the grove up to the three ponds along the cropped north edge.
  for(let x=0;x<29;x++){
   if(x<3||x===23||x>=27)put(0,0,x,-1)
   else if(x>=8&&x<=14){
    put(2,1,x,-2)
    put(x===10||x===14?10:9,5,x,-1)
   }else put(2,1,x,-1)
  }
  put(0,0,0,0,29,20)
  // Taper only the outer tree rows where they meet the cliff terraces.
  for(let row=20;row<26;row++){
   const inset=Math.min(3,row-19)
   put(inset,row,inset,row,29-2*inset)
  }
  // The next narrower row exposes these two trees above the cliffs.
  for(const x of [2,26])put(3,21,x,21)
  const landing=(u,v,x,y,w=1)=>stamp(entrance.file,u,v,ax+x,ay+y,w)
  trail(landing,0,8)
  // Continue the five west and four east cliff faces to the source map.
  for(let y=-3;y<0;y++){
   landing(1,0,1,y,5)
   landing(29,0,29,y,4)
  }
  // Two one-tile trees between the pond and trail have no room
  // for crowns. Continue the clearing right up to the water instead.
  for(const x of [21,22])landing(9,1,x,-5)
  landing(0,0,0,-1)
  landing(33,0,33,-1)
 }
 // Rebuild only the regional entrance, preserving native flower and sea
 // animation groups. The standalone captures keep their original warps.
 const w=entrance.w/16,h=entrance.h/16
 const {img,patches}=renderTerrain([entrance],[[0,0,w,h]],0,0,w,h,{paint({tile}){
  const put=(...args)=>tile(entrance.file,...args)
  put(0,0,0,0,w,h)
  trail(put,8,path.length)
  put(18,1,22,2)
  put(18,1,26,5)
 }})
 surface.set(entrance,{...entrance,img,patches})
 return {forest,entrance,actor,view,whole,paint,ax,ay,onCoast}
}

// Continue Route 131's deep-water marking up to the cave entrance.
const trench=(x,y)=>(y===258&&x>=527&&x<=535)||(y===259&&x>=524&&x<=542)
// Complete the visible bottom halves (0x158/159) of the Frontier reef
// with their native 0x150/151 upper halves from Route 105. The first
// rock has its left half behind the tower.
const eastSeam=(x,y)=>trench(x,y)||
 (y===323&&(x===625||x>=628&&x<=665&&x%4<2))||
 (x>=773&&x<=783&&y>=174&&y<=179)
function paintEast(tile,x,y,g,atlas){
 if(trench(x,y)){
  const rim=!trench(x,y-1)||!trench(x-1,y)||!trench(x+1,y)
  tile('Route131',rim?24:25,0,x,y)
  return
 }
 if(y===323){
  tile('Route105',7+x%2,0,x,y)
  return
 }
 // Continue the League's wall band under the eaves, with stone behind the slopes.
 if(y===179)tile('EverGrandeCity',x-760,1,x,y)
 else tile('EverGrandeCity',7,0,x,y)
 // The gate at (24,19) has two end tiles on each side and a repeatable
 // central slat. Crop out the path and grass along its beveled outline.
 function tier(start,top,width){
  const col=x-start
  if(col<0||col>=width)return
  const u=col<2?24+col:col>=width-2?29+col-width:26
  for(let j=0;j<16;j++){
   const k=y*16+j-top
   if(k<0||k>=42)continue
   const inset=k<7?14-k:k===7?1:0
   const left=col===0?inset:0,right=col===width-1?inset:0
   const w=16-left-right
   g.drawImage(atlas.EverGrandeCity,u*16+left,305+k,w,1,x*16+left,y*16+j,w,1)
  }
 }
 tier(773,177*16,11)
 tier(775,175*16-4,7)
}

function addLandmarkRoofs(stamp){
 // Inset Fallarbor's gold roof tiles between the upper League tier's two bevels.
 stamp('FallarborTown',0,61/16,776.5,175+2/16,4,1.5,false)

 // The Battle Tower straddles the y=320 chunk boundary. Stamping both
 // sides after the sea pass clears the wave animation under each panel.
 function deck(x,y,width){
  for(let i=0;i<width;i++){
   const u=i===0?28:i===width-1?32:29
   stamp('RustboroCity',u,24,x+i,y,1,3,false)
  }
 }
 deck(608,321,17)
 // Align the raised glass section with the tower's existing window bays.
 stamp('BattleFrontier',68,10,612,319,9,3.5,false)
 for(let j=0;j<3;j++){
  stamp('RustboroCity',28,25,612,319+j,.25,1,false)
  stamp('RustboroCity',32.75,25,620.75,319+j,.25,1,false)
 }
 deck(612,316,9)
 // Center Rustboro's vents above the two red columns.
 for(const x of [610,623])stamp('RustboroCity',16.5,401/16,x-10/16,321.75,20/16,21/16,false)
}

// Route 115's western cliff ends on a concave surf tile. Carry its
// sand two tiles west and turn the beach back towards the north coast.
function paintNorthwestRim({tile,beach,ledge}){
 const at=(x,y)=>x< -2||y<36||y>40?0:x>=0&&y===38?3:1
 for(let y=36;y<40;y++)for(let x=-2;x<0;x++){
  beach(x,y,at)
  ledge(x,y,at)
 }
 // Match the native corner at x=0 with one outer turn and a flat beach.
 tile('Route109',26.5,35,-2,40,2,.5)
 tile('Route109',2,.5,-2,40.5,2,.5)
}

function paintWestRim({tile,water,grass,rock,g,atlas}){
 // Continue the staggered cliff west of the Devon building. Use the
 // opposite bend and the foam under the forest on Route 104 to return.
 const ledges=[
  [154,-1],[157,-2],[159,-3],[163,-4],[165,-5],[166,-6],[169,-7],[173,-8],
  [177,-7],[179,-6],[180,-5],[183,-4],[190,-5],[194,-6],[195,-7],[199,-8],
  [201,-9],[206,-8],[208,-7],[209,-6],[213,-5],[214,-4],[216,-3],[218,0]
 ]
 const rim=y=>ledges.findLast(([v])=>v<=y)?.[1]??0
 for(let y=140;y<240;y++){
  const k=rim(y),prev=rim(y-1)
  for(let x=-12;x<0;x++){
   if(x<k)water(x,y)
   else grass(x,y)
  }
  // Paint open water only on the outside. The inner bend uses 0x89
  // so an animated column of sea cannot run down the middle of it.
  if(k<prev){
   tile('Route109',2,13,k,y)
   // Continue the narrow rim under the foot of the previous wall.
   if(prev<0)tile('RustboroCity',2,30,prev,y,.5,.5)
  }
  else if(k<0){
   if(y<203&&k===prev)tile('RustboroCity',1,31,k,y)
   else tile('Route104',4,k>prev?38:39,k,y)
  }
  if(k>prev){
   if(y<203)tile('Route109',2,15,prev,y)
   else tile('Route104',4,40,prev,y)
   for(let x=prev+1;x<k;x++)tile('Route104',0,38,x,y)
  }
 }
 // The foot of the southern cape narrows to the exact beach at x=0.
 tile('Route109',26,28,-10,203)
 for(let y=204;y<220;y++){
  const k=rim(y),prev=rim(y-1),before=rim(y-2)
  if(k>prev||prev<=before)tile('Route104',3,40,prev-1,y)
  if(prev>before){
   tile('Route104',3,41,before-1,y)
   for(let x=before;x<prev-1;x++)tile('Route104',0,39,x,y)
   tile('Route104',prev===0?0:3,39,prev-1,y)
  }
 }
 // Keep the 2x2 crowns aligned with Rustboro's tree rows.
 for(const [x,a,b] of [[-2,162,210],[-4,168,182],[-4,194,210],[-6,172,178],[-6,198,208]]){
  for(let y=a;y<b;y+=2){
   g.drawImage(y===a?atlas.LittlerootTown:atlas.Route101,0,y===a?284:28,32,4,x*16,y*16-4,32,4)
   tile('Route101',2,11,x,y,2,2)
  }
 }
 treeTips(g,atlas.LittlerootTown,-4,210,2)
 tile('Route103',51,5,-5,209)
 for(let x=-5;x<0;x++){
  const last=x===-5?212:x===-4?213:x===-3?215:217
  for(let y=210;y<=last;y++)tile('Route104',x&1,y===last?37:x>=-4&&y<=211?30+(y-210):36,x,y)
 }
 for(const [x,y] of [[-9,156],[-7,159],[-11,175],[-8,185],[-11,188],[-12,201],[-9,217],[-6,223],[-3,226]])rock(x,y,true)
}

// The top four pixels of a broadleaf tree are in the preceding
// metatile. Copy just the leaf silhouette from Littleroot so a rock,
// trunk or offset tree behind it keeps its own background.
function treeTips(g,tree,x,y,count){
 for(let i=0;i<count;i++){
  const l=(x+2*i)*16,t=y*16-4
  for(const [u,v,w] of [[12,0,3],[17,0,3],[11,1,10],[9,2,14],[8,3,16]])
   g.drawImage(tree,u,284+v,w,1,l+u,t+v,w,1)
 }
}

function paintEastRim({tile,water,rock}){
 const city='EverGrandeCity'
 for(let y=160;y<260;y++)for(let x=800;x<812;x++)water(x,y)
 // Use the original sea-facing corner, wall, and foot from Ever Grande.
 // Rows follow the existing diagonal terraces to their seaward ends.
 const outline=[[180,1],[181,2],[183,3],[185,4],[187,5],[188,6],[197,7],[201,6],[202,5],[204,4],[206,5],[209,6],[211,7],[214,8],[217,9],[220,8],[222,7],[223,6],[225,5],[226,4],[227,3],[229,2],[231,1],[234,0]]
 const end=y=>outline.findLast(a=>a[0]<=y)?.[1]??0
 for(let y=180;y<=233;y++){
  const w=end(y),first=end(y-1),next=end(y+1)
  for(let i=0;i<w;i++){
   const x=800+i
   if(i===w-1)tile(city,...(w>first?[29,72]:w>next?[39,55]:[39,54]),x,y)
   else tile(city,12,0,x,y)
  }
 }
 // Continue the six stepped terraces where they meet the edge of the source map.
 for(const start of [195,199,203,213,217,227]){
  for(let i=0; i<10; i++){
   const y=start+i+(start===213&&i>2?1:0)
   if(i>=end(y)-1)break
   tile(city,12,1,800+i,y)
   if(i<end(y+1)-1)tile(city,11,1,800+i,y+1)
  }
 }
 // Flower shelves. Stamp the upper bends and diagonal lower turns with
 // Ever Grande's own corners so no turf butts against a sheer rock face.
 function shelf(x,y,n){
  tile(city,38,25,x+1,y-1,2,1)
  tile(city,37,26,x,y,2,1)
  tile(city,37,27,x,y+1,1,n)
  tile(city,37,31,x,y+n+1,2,1)
 }
 shelf(801,189,3)
 tile(city,38,32,802,194,2,1)
 tile(city,39,33,803,195)
 shelf(803,212,4)
 rock(807,188,true)
 rock(809,193,false)
 rock(808,202,true)
 rock(805,228,true)
 rock(803,233,false)
}

// Move only the inner basin south, using three rows of the flat apron
// below it. The forest, lower terraces and cable station stay in place.
const craterDrop=3
// The summit capture starts mid-tile. Each donor is [column, row, crop
// in pixels]. Most rows start 8px early, a few on the west start 7px early.
const rimTiles={
 '.':[0,11],'/':[7,2,7],'_':[8,10],'\\':[9,10],
 '(':[0,1,7],'=':[8,12],'L':[0,10],'J':[9,12],
 '[':[11,8,7],']':[1,10],'a':[3,2,7],
 W:[14,3,7],R:[25,2],D:[15,2],B:[18,2],'-':[19,2],
 '~':[16,4],'*':[17,2]
}
// Source columns 7–29. The two open lava channels in the original
// capture meet a stepped front (-), rounded corners (D,B) and side
// walls (W,R). The last row joins the original basin below the rim.
const craterRim=[
 '.......................',
 '........./______\\......',
 '......./__[====]__\\....',
 '...../__[=J----L=]__\\..',
 '..../_[=J-D~~~~B-L=]_/.',
 '....[==WD~~*~~~*~BR/a(/'
]

// The top contour (~) is Route 112's exposed rim against Route 113 ash.
// Interior ledges use the summit's rock-backed rims (_), side walls (| :)
// and opposite turns (Lp and rJ). Keep a landing between each stair (=).
// Spaces leave the original station fence and lower staircase in place.
const northRidge=[
 '####(~~~~~~~~~~)#######################',
 '#(~~7.aaa..a./_f~~~~~~~~~~~)###########',
 '.|....ttt..t.|.......r---=-J~~~~~)#####',
 '.L-=------p..L-------J/_____>_>..:~~~~)',
 '..........L----------pL--=--J.:rd:....:',
 '.............                       r-J'
]
const ridgeTiles={
 '.':[0,26],'-':[11,26],'=':[26,27],L:[3,26],p:[4,26],r:[27,26],J:[29,26],
 '|':[0,18],':':[31,28],a:[5,28],d:[32,27],t:[8,28],
 '/':[7,10,8],'_':[8,10,8],'>':[9,10,8],'7':[3,2,7],f:[11,6,7]
}
// Lavaridge metatiles 0x26B, 0x26C and 0x26D, in order.
const exposedRim={'(':[25,8],'~':[10,5],')':[13,5]}
function paintNorthRidge(peak,g,tile,ashBank,x){
 const u=x-120,left=x*16
 // The station capture starts nine pixels into a metatile. Carry the
 // original columns down to the fence, using flat ground to the west.
 g.drawImage(peak,(u<9?10:u)*16,25*16,16,7*16,left,20*16,16,7*16)
 // The spur just west of the station shares the crater's higher grid.
 if(x===127)g.drawImage(peak,9*16,10*16-8,16,16,left,26*16,16,16)
 tile('Route113',21,5,x,20)
 for(let row=0;row<northRidge.length;row++){
  const key=northRidge[row][u-1],y=21+row-9/16
  if(key===' ')continue
  if(key==='#'){tile('Route113',21,5,x,y);continue}
  if(exposedRim[key]){
   ashBank('Route112',...exposedRim[key],x,y,true,16)
   continue
  }
  const [col,line,crop=9]=ridgeTiles[key]
  g.drawImage(peak,col*16,line*16-crop,16,16,left,y*16,16,16)
 }
 // Close the paired canopies on the route grid, above the rock edge.
 if(u===1){
  tile('Route113',3,16,x,20)
  tile('Route113',19,1,x,21)
  ashBank('Route112',...exposedRim['~'],x,22,true,16)
 }else if(u<=4||u>=17&&u<=32)tile('Route113',19+x%2,1,x,20)
 if(u>=36){
  // The easternmost crown continues the tree at Route 113 (59,19).
  const crown=[[16,0],[76,1],[16,0],[17,0]][u-36]
  tile('Route113',...crown,x,20)
  tile('Route113',u-20,1,x,21)
  if(u===37||u===38)tile('Route113',19+x%2,1,x,22)
 }
}

const craterEdge=y=>y<23?97:y<26?94:y<35?92:y<40?93:y<43?94:y<46?96:y<48?99:102
const crater=(x,y)=>y>=20&&y<50&&x>=craterEdge(y)&&
 (x<128-Math.max(0,y-44)||y<=24&&x<148||y===25&&x===128)
// The outer terraces share the station's grid, nine pixels above the
// atlas rows. L and J finish a wall, p and q turn the face downhill.
// Rows start at y=25. Leave the untouched inner slopes on the source map.
const slopeTiles={'/':[7,10,8],'_':[8,10,8],'|':[0,18],L:[3,18],p:[4,18],'-':[10,18],'.':[16,18],q:[28,21],J:[28,22]}
const slopeRows=[
 [94,'Lp'],...Array(7).fill([95,'|']),[94,'||'],
 [92,'Lp||'],[93,'||'],[93,'||'],[93,'|Lp'],[93,'|.|'],[93,'Lp|.'],
 [94,'|LpLp.L-p'],[94,'|.LpL--p|'],[94,'L-pL--p'],[96,'|...|'],[96,'|...|'],
 [96,'L--pL-pL--pL--J......q--JqJ..qJ'],
 [99,'|..L-p.Lp..q------J..qJ..qJ'],
 [99,'L--p.L-pL--J......q--Jq--J'],
 [102,'L-p.L----------J.q-J'],
 [104,'L--------------J']
]
function paintCrater(peak,g,tile,ashBank,x,y){
 const u=x-91,v=y-22
 const mt=(a,b)=>tile('MtChimney-Peak',a,b,x,y)
 const ground=()=>mt(16,18)
 if(y===20){tile('Route113',2+x%2,16,x,y);return}
 if(y===21){tile('Route113',20-x%2,1,x,y);return}
 // The two western shelves step out one row below the forest.
 if(y===22||y===23&&x<97){
  const edge=x===craterEdge(y)?'(':'~'
  ashBank('Route112',...exposedRim[edge],x,y,true,16)
  return
 }
 if(y===26&&x<=94){
  if(x===92)ashBank('Route112',...exposedRim['('],x,y,true,16)
  else mt(u,2-7/16)
  return
 }
 if(y>=25){
  const [left,row]=slopeRows[y-25]
  const donor=slopeTiles[row[x-left]]
  // Carry the underlying shelf (including both vertical walls) up to
  // the last pixel of the overhanging face. Rows are painted north first.
  const exposed=x<craterEdge(y+1)||y===49||y>=47&&x>=122||y===48&&(x<104||x>=120)
  if(exposed){
   if(x===124)mt(0,21) // Upper half of the station side's last corner.
   else if(y===34)tile('Route114',0,23,x,y)
   else tile('Route103',x===97?79:x===118?38:39,0,x,y)
  }else if(donor){
   if(y<45)mt(u,v)
   else ground()
  }
  if(donor){
   g.drawImage(peak,donor[0]*16,donor[1]*16-9,16,16,x*16,y*16-9,16,16)
   return
  }
  if(exposed)return
 }
 if(x===craterEdge(y)){mt(0,18);return}
 if(v<craterRim.length&&u>=7&&u<=29){
  const [a,b,crop=8]=rimTiles[craterRim[v][u-7]]
  mt(a,b-crop/16)
  return
 }
 // Clear the old lip on the west and keep the approach from the
 // eastern stair open as far as the trainers on the summit.
 if(y===28&&u>=7&&u<=10){ground();return}
 if(y>=27&&y<30&&u>=30&&u<=33){
  if(y===29&&u===33)mt(9,9.5)
  else ground()
  return
 }
 if(u>=11&&u<=29&&v<=18){mt(u,v-craterDrop);return}
 // The southern stair now leads east. Close the upper tread with rock.
 if(x===116&&y>=43&&y<=44){mt(22,y-22);return}
 mt(u,v)
}


// Jagged Pass and the shelf below Lavaridge share these red walls.
const passRock={'.':[12,0],'|':[3,1],':':[24,0],L:[3,2],J:[24,2],p:[5,2],r:[22,2],
 '=':[4,2],'/':[4,15],'_':[5,15],q:[7,15],S:[13,7],'-':[11,9],'<':[18,16],'>':[14,16]}

// The two warps are 25 tiles farther apart east-west on the continuous
// atlas. Carry the last two ledges east to the Route 112 forest entrance.
function jaggedPass(areas){
 const source=areas.find(a=>a.file==='JaggedPass')
 const jp=source.img,route=areas.find(a=>a.file==='Route112').img
 const img=Object.assign(document.createElement('canvas'),{width:43*16,height:29*16})
 const g=img.getContext('2d'),cells=new Set()
 g.translate(-127*16,-37*16)
 const stamp=(x,y,u,v,w=1,h=1,s=jp)=>{
  g.drawImage(s,16*u,16*v,16*w,16*h,16*x,16*y,16*w,16*h)
  for(let i=0;i<w;i++)for(let j=0;j<h;j++)cells.add((y+j)*256+x+i)
 }
 // Complete Lavaridge metatiles on the pass grid. L/J close a face,
 // p/r turn it downhill, i/I place a crown on ground/rock and v its
 // trunk. Spaces preserve the original map or the previous stamp.
 const rows=(x,y,lines)=>lines.forEach((line,j)=>{
  for(let i=0;i<line.length;i++){
   const k=line[i]
   if(k===' ')continue
   if(k==='I')stamp(x+i,y+j,0,22,1,1,route)
   else if(k==='i'||k==='v')stamp(x+i,y+j,9,k==='i'?10:11,1,1,route)
   else stamp(x+i,y+j,...passRock[k])
  }
 })
 // The trail keeps its original offset throughout, from the entrance
 // stairs past the Magma Hideout to the tall grass below the cave.
 stamp(137,37,10,6,8,2)
 stamp(135,39,8,8,12,2)
 stamp(135,41,8,10,14)
 stamp(135,42,8,11,16)
 stamp(134,43,7,12,17,3)
 stamp(131,46,4,15,23,9)
 stamp(131,55,4,24,18,5)
 // Leave the summit's diagonal intact west of the pass.
 rows(129,37,[
  '.L=p',
  '...|',
  '...|',
  '...L=='
 ])
 rows(131,41,[
  'L==p',
  '...|',
  '...',
  '...',
  'L==='
 ])
 // Continue the spur below the last summit turn and close its foot.
 rows(127,53,['/__q','L==J','L'])
 stamp(128,55,1,24,3,5)
 rows(128,59,['L==J'])
 // Ash trees flanking the stair and above the western ledge.
 for(const [x,y] of [[133,37],[135,37],[147,37],[149,37],[131,42]])stamp(x,y,24,16,2,3)
 // The original east wall, from the two ash trees to the bend above town.
 stamp(151,39,24,8,6,16)
 stamp(154,52,9,10,1,2,route)
 rows(145,37,[
  '..    .r=J..::I',
  '..    .:..r=J:v',
  '        ..',
  '  ====',
  '    ..'
 ])
 // Carry the right-hand faces into Route 112, above the cable stop.
 rows(157,39,[
  'rJr',
  ':i:r',
  'Jv::',
  '.rJ:r',
  '=JrJ:r',
  '==JrJ:',
  '..rJrJ',
  'irJ.:',
  'v:.rJ',
  '=Jr',
  'ii:',
  'vv:r',
  'irJ:r',
  'v:.II',
  'i:.vv',
  'v:i',
  'iIv',
  'vv.'
 ])
 // Carry the ledges east, leaving a level row on either side of
 // each pair of stairs. The pines on the two outer corners grow out
 // of the rock face, just as on Route 112.
 rows(149,55,[
  '  ...I=J',
  '  ...v..',
  '  .........',
  '-->I===SS===I',
  '...v.....'
 ])
 stamp(149,55,22,24,2,3)
 stamp(158,59,1,26,2,1,route)
 rows(160,57,[
  '...ii..ii',
  '  .vv..vv',
  '.v....  .',
  '<-SS->  .',
  'i.....  .',
  'v........',
  ' ...rI...',
  '     v...'
 ])
 stamp(166,59,22,24,2,3)
 stamp(160,63,8,35)
 stamp(160,64,8,36,4)
 stamp(164,64,21,36)
 // The exit on the original map continues through these two tree rows.
 stamp(166,65,13,13,2)
 for(const x of [160,161,162,163,164,165,168])stamp(x,65,35,10,1,1,route)
 const contains=(x,y)=>x>=127&&x<170&&y>=37&&y<66&&cells.has(Math.floor(y)*256+Math.floor(x))
 return {img,source,x:127*16,y:37*16,w:img.width,h:img.height,patches:{},contains}
}

function mountPyre(route,exterior,peak){
 const img=Object.assign(document.createElement('canvas'),{width:640,height:640})
 const g=img.getContext('2d')
 g.drawImage(route,0,0)
 const mask=new Uint8Array(1600)
 function stamp(src,u,v,w,h,x,y){
  g.drawImage(src,16*u,16*v,16*w,16*h,16*x,16*y,16*w,16*h)
  for(let j=y;j<y+h;j++)mask.fill(1,j*40+x,j*40+x+w)
 }
 const summit=(u,v,w,h,x=u-3,y=v+7)=>stamp(peak,u,v,w,h,x,y)
 // Keep every original ocean and sea-facing tile of Route 122 intact.
 summit(18,1,12,1)
 summit(17,2,13,7)
 summit(16,9,15,3)
 summit(13,12,21,7)
 // Match the native corners and both ends of each terrace.
 const donors={
  g:[19,2], L:[17,1],R:[29,1],l:[18,2],r:[28,2],
  '(': [18,1], ')':[28,1],'-':[19,1], '[':[38,7],']':[36,7],
  '<':[6,7], '=':[8,3], '>':[33,13], '.':[40,15],
  a:[16,2],b:[30,2]
 }
 function row(x,y,line){
  for(const [i,c] of [...line].entries())if(c!==' ')summit(...donors[c],1,1,x+i,y)
 }
 // Both upper grave plots share the same rise as the summit altar.
 row(9,13,'(---)             (---)')
 row(9,14,'l   r             l   r')
 row(9,15,'l   r             l   r')
 summit(10,4,3,2,10,14)
 summit(34,4,3,2,28,14)
 row(9,16,'lgggr             lgggr')
 row(9,17,'lggg[             ]gggr')
 row(9,18,'lgggg             ggggr')
 row(9,19,'lb                   ar')
 row(9,20,'L<                   >R')
 row(9,21,'L[                   ]R')
 row(9,22,'Lb                   aR')
 row(9,23,'L<                   >R')
 row(9,24,'L[                   ]R')
 row(9,25,'L(l                 r)R')
 row(9,26,'L<l                 r>R')
 // Two halves of the exterior's grave row flank the summit's wider path.
 stamp(exterior,14,11,5,1,14,26)
 stamp(exterior,21,11,5,1,22,26)
 summit(22,18,3,1,19,26)
 summit(9,5,2,1,12,26)
 summit(9,5,2,1,27,26)
 row(11,27,'<=================>')
 row(11,28,'.........')
 row(23,28,'.>')
 return {img,contains:(x,y)=>x>=0&&y>=0&&x<40&&y<40&&!!mask[Math.floor(y)*40+Math.floor(x)]}
}

// Both sides of a map join must use the same animation patches as
// their donor, including the foam under a partly submerged rock.
function waterJoins(surface,areas){
 function revise(file,edit,donors=[]){
  const route=areas.find(a=>a.file===file)
  const w=route.w/16,h=route.h/16
  function paint({tile}){
   tile(file,0,0,0,0,w,h)
   edit((...args)=>tile(file,...args),tile)
  }
  const layer=renderTerrain([route,...donors],[[0,0,w,h]],0,0,w,h,{paint,contains:()=>true})
  surface.set(route,{...route,img:layer.img,patches:layer.patches})
 }
 // Open one passage through each rock barrier. Some top halves
 // of the 2 × 2 stones include a riverbank, which must stay put.
 function clear(file,rocks,u,v){
  revise(file,put=>{
   for(const [x,y,bank] of rocks)for(let i=0;i<2;i++){
    const [a,b]=bank??[u,v]
    put(a,b,x+i,y)
    put(u,v,x+i,y+1)
   }
  })
 }
 // The League's outer wall meets Route 128. Carry the animated
 // water edge past the grass notch on the regional copy.
 revise('EverGrandeCity',put=>{
  put(0,42,0,49,2,1)
  put(0,52,0,50,2,2)
 })
 // Finish the headland above Lilycove with a continuous waterline.
 revise('LilycoveCity',(_,tile)=>{
  tile('Route119',0,36,36,0,2,1)
  tile('Route119',15,0,38,0,1,2)
  tile('Route119',24,27,36,1)
  tile('Route119',13,1,37,1)
 },[areas.find(a=>a.file==='Route119')])
 // The captured Route 106 reef sits one row above its Emerald
 // layout and vanishes halfway when waves start. Restore rows 7-8.
 revise('Route106',put=>{
  put(10,5,10,6,2,1)
  put(14,8,10,7,2,2)
 })
 // Route 125 ends at the upper half of the rock above Mossdeep.
 revise('MossdeepCity',put=>put(2,4,2,0,2,1))
 clear('Route119',[[6,110]],16,0)
 clear('Route118',[[22,4],[22,18]],23,0)
 clear('Route114',[[5,16,[0,16]],[7,17]],0,17)
 clear('SafariZone',[[111,64,[113,64]]],108,65)
}

// Sootopolis uses the complete 60 × 60 map with a wider limestone rim.
// Each row in the profile gives the first y and inclusive west/east bounds.
function sootopolis(route,city){
 if(route.w!==1280||route.h!==1280||city.w!==960||city.h!==960)throw Error('Unexpected Sootopolis map dimensions')
 const profile=[
  [6,28,47],[7,21,56],[8,14,66],[9,11,69],[10,9,70],[13,8,71],
  [16,8,72],[18,7,72],[20,6,73],[24,5,73],[27,5,74],[31,4,74],[34,4,75],[37,3,75],
  [40,4,75],[42,5,75],[44,5,74],[49,6,74],[54,6,73],[57,7,73],[61,7,72],
  [66,8,72],[68,9,71],[70,10,70],[71,14,66],[72,19,62],[73,25,57],[74,31,43]
 ]
 const rows=[]
 for(let y=6;y<=74;y++)rows[y]=profile.findLast(([v])=>v<=y)
 const inner=(x,y)=>x>=10&&x<70&&y>=10&&y<70
 const land=(x,y)=>!!rows[y]&&x>=rows[y][1]&&x<=rows[y][2]
 // Coordinates of the former 80 × 80 frame in Route 126. The city
 // crosses into generated ocean to the west and south, clear of Sky Pillar.
 const dx=-26,dy=14
 const left=route.x/16+dx,top=route.y/16+dy
 const extension=[]
 // Preserve dive behavior while the crater is translated and repainted.
 const diveTiles=new Set(),nativeDeep=new Set()
 const key=(x,y)=>(y+64)*256+x+64
 for(const run of route.pool.runs.split(';')){
  const [y,l,r]=run.split(',').map(Number)
  for(let x=l;x<=r;x++)nativeDeep.add(key(x,y))
 }
 function stamp(u,v,x,y,w=1,h=1){
  for(let i=0;i<w;i++)for(let j=0;j<h;j++){
   const k=key(x+i,y+j)
   if(nativeDeep.has(key(u+i,v+j)))diveTiles.add(k)
   else diveTiles.delete(k)
  }
 }
 const native=(x,y)=>x>=0&&x<80&&y>=0&&y<80
 function paint({tile:draw}){
  // The same stamps cross both borders. The route and the neighbouring
  // ocean chunks each clip the pixels and 8px animation patches they own.
  function tile(file,u,v,x,y,w=1,h=1){
   stamp(file===route.file?u:-64,v,x+dx,y+dy,w,h)
   if(x+dx+w>0&&y+dy<80)draw(file,u,v,x+dx,y+dy,w,h)
   if(x+dx<0||y+dy+h>80)extension.push([file,u,v,left+x,top+y,w,h])
  }
  const put=(x,y,u,v,w=1,h=1)=>tile(route.file,u,v,x,y,w,h)
  // Keep the headlands, sandbar and eastern reef where they meet
  // Routes 124 and 127. Open the old crater and its submerged ledges.
  stamp(0,0,0,0,80,80)
  draw(route.file,0,0,0,0,80,80)
  for(const x of [7,8]){stamp(7,0,x,18);draw(route.file,7,0,x,18)}
  const reef=[[23,43],[34,50],[36,53],[42,59],[60,61],[66,52],[74,54],[80,52]]
  for(let y=19;y<80;y++){
   // Follow the inner edge of the reef. Each step clears whole rocks.
   const [,end]=reef.find(([limit])=>y<limit)
   for(let x=0;x<end;x++)if(!land(x-dx,y-dy)){stamp(7,0,x,y);draw(route.file,7,0,x,y)}
  }
  // Complete the curve of the dive shelf outside the new rim.
  function trench(runs,vertical=true){
   for(const [a,b,l,h] of runs){
    for(let i=a;i<=b;i++)for(let j=l;j<=h;j++){
     const x=vertical?j:i,y=vertical?i:j
     const cap=j===l||j===h||i===runs[0][0]||i===runs.at(-1)[1]
     put(x,y,26,cap?1:2)
    }
   }
  }
  trench([[13,14,5,7],[15,16,4,7],[17,18,3,6],[19,20,2,5],[21,23,2,4],[24,27,1,3],[28,31,1,2]])
  trench([[37,40,1,2],[41,45,1,3],[46,50,2,3],[51,55,2,4],[56,60,3,5],[61,64,3,4]])
  trench([[18,21,76,78],[22,25,77,80],[26,33,78,82],[34,42,79,83],[43,48,78,82],
   [49,52,77,81],[53,57,76,80],[58,61,75,78],[62,66,74,76]])
  trench([[20,24,73,75],[25,29,74,76],[30,33,75,77],[34,49,76,77],
   [50,54,75,77],[55,59,75,76],[60,63,74,76],[64,67,73,75],[68,70,72,74]],false)
  for(const [x,y,w,h] of [
   [2,32,2,2],[4,62,2,2],
   [14,75,3,3],[42,78,2,2],[50,78,2,2]
  ])put(x,y,x,y,w,h)
  put(75,64,65,0,2,2)
  put(76,32,75,32,2,2)
  put(73,67,65,0,2,2)
  put(71,70,65,0,2,2)
  put(62,74,60,73,2,2)
  put(2,21,65,0,2,2)
  for(const [x,y] of [[4,12],[1,38],[1,51],[24,76],[67,72],[75,22],[75,57]])put(x,y,34,19,2,2)
  // Match Route 126's outer surf, then its two limestone terraces. Each
  // level uses the original convex and concave corners from the crater.
  for(let y=6;y<=74;y++)for(let x=rows[y][1];x<=rows[y][2];x++){
   if(inner(x,y))continue
   const l=!land(x-1,y),r=!land(x+1,y),t=!land(x,y-1),b=!land(x,y+1)
   if(t)put(x,y,l?36:r?48:37,34)
   else if(b)put(x,y,l?25:r?60:57,l?50:r?51:57)
   else if(l||r)put(x,y,l?25:60,l?42:43)
   else if(!land(x-1,y+1))put(x,y,26,50)
   else if(!land(x+1,y+1))put(x,y,59,51)
   else put(x,y,25,22)
  }
  function tier(inside){
   for(let y=6;y<=74;y++)for(let x=4;x<=75;x++){
    if(inner(x,y)||!inside(x,y))continue
    // Route 126's inside bends have a submerged lip under the
    // limestone. Keep both halves when the next tier reaches them.
    if(!land(x-1,y+1)||!land(x+1,y+1))continue
    const l=!inside(x-1,y),r=!inside(x+1,y),t=!inside(x,y-1),b=!inside(x,y+1)
    if(l||r||t||b)put(x,y,l?24:r?26:25,t?21:b?23:22)
    else if(!inside(x-1,y-1))put(x,y,16,21)
    else if(!inside(x+1,y-1))put(x,y,58,24)
    else if(!inside(x-1,y+1))put(x,y,22,23)
    else if(!inside(x+1,y+1))put(x,y,17,22)
    else put(x,y,25,22)
   }
  }
  const inset=(x,y,d)=>land(x-d,y)&&land(x+d,y)&&land(x,y-d)&&land(x,y+d)
  tier((x,y)=>inset(x,y,1))
  tier((x,y)=>inset(x,y,3))
  // End the west guardrails one tile beyond the city capture.
  for(const y of [20,31,38]){
   tile(city.file,39,4,9,y)
   if(y!==38)put(9,y+1,24,23)
  }
  tile(city.file,0,0,10,10,60,60)
 }
 const layer=renderTerrain([route,city],[[0,0,80,80]],0,0,80,80,{paint,contains:native})
 // Frame the entire rim, including in portrait orientation.
 const view={x:(left+2)*16,y:(top+4)*16,w:76*16,h:72*16,
  contains:(u,v)=>land(Math.floor(u/16)-left,Math.floor(v/16)-top)}
 // Extend Route 126's music to the sea on the far side of the crater.
 const shelf=(x,y)=>x>=left-2&&x<left+80&&y>=top&&y<top+80&&
  (x>=551||y<227) // Sky Pillar and the water alongside it stay separate.
 const area={...route,img:layer.img,patches:layer.patches}
 // Preserve local coordinates and movement graphs, translating only
 // those swimmers whose paths would cross the new limestone rim.
 const homes={'9,48':[-26,48],'51,65':[61,67],'15,66':[15,90],'7,66':[5,90]}
 const swimmers=route.objects.map(o=>{
  const [x,y]=homes[o.x+','+o.y]??[o.x,o.y]
  return {file:route.file,x:route.x+(x-o.x)*16,y:route.y+(y-o.y)*16,objects:[o]}
 })
 return {view,swimmers,diveTiles,area,x:left+10,y:top+10,extension,city,shelf,route}
}

// A mountain view owns only its painted metatiles. Preserve native
// coordinates for animation and keep each complete source map available.
export function mountains(areas){
 const find=file=>areas.find(a=>a.file===file)
 const chimney=find('MtChimney-Peak'),pyre=find('MtPyre-Peak(2)'),jagged=find('JaggedPass')
 const route112=find('Route112'),route122=find('Route122')
 const route126=find('Route126'),city=find('SootopolisCity')
 const caldera=sootopolis(route126,city)
 const pass=jaggedPass(areas)
 const island=mountPyre(route122.img,find('MtPyre-Peak(1)').img,pyre.img)
 const slope=Object.assign(document.createElement('canvas'),{width:route112.w,height:route112.h})
 const ctx=slope.getContext('2d')
 ctx.drawImage(route112.img,0,0)
 ctx.drawImage(pass.img,pass.x-route112.x,pass.y-route112.y)
 const surface=new Map([[route112,{...route112,img:slope}],[route122,{...route122,img:island.img}]])
 surface.set(route126,caldera.area)
 waterJoins(surface,areas)
 // At a direct join there is no generated row to paint. Work on
 // regional copies only, keeping earlier changes such as Safari's river.
 function edge(file){
  const a=find(file)
  if(!surface.has(a)){
   const img=Object.assign(document.createElement('canvas'),{width:a.w,height:a.h})
   img.getContext('2d').drawImage(a.img,0,0)
   surface.set(a,{...a,img})
  }
  return surface.get(a).img.getContext('2d')
 }
 function finishRow(file,x,y,count,u,v,donor=file){
  const g=edge(file),img=find(donor).img
  for(let i=0;i<count;i++)g.drawImage(img,u*16,v*16,16,16,(x+i)*16,y*16,16,16)
 }
 // The extended wall runs west instead of turning down to the river.
 for(let y=11;y<=12;y++)finishRow('Route114',0,y,2,18,1)
 for(let y=13;y<=14;y++)finishRow('Route114',0,y,3,22,0)
 finishRow('Route114',0,15,3,7,15)
 // Route 113 ends halfway through a staggered row of ash trees. Complete
 // each pair on Route 112's border before starting the conifer crowns.
 const roots=[1,2,2,1,0,0,1,1,1,2,2,1,0,0,0]
 for(const [x,foot] of roots.entries()){
  for(let y=0;y<foot;y++)finishRow('Route112',x,y,1,18-(x&1),y,'Route113')
  finishRow('Route112',x,foot,1,19+((x+foot)&1),1,'Route113')
  finishRow('Route112',x,foot+1,1,35,10)
 }
 finishRow('Route112',roots.length,0,40-roots.length,35,10)
 finishRow('Route112',0,4,9,9,4) // Trunks above the volcanic rim
 finishRow('Route112',16,5,5,9,4)
 finishRow('MauvilleCity',37,0,3,22,0) // Below Route 111's clearing
 finishRow('Route119',0,139,1,12,0) // Above Route 118's cliff
 // The west edge of Verdanturf meets the Route 116 trees.
 finishRow('VerdanturfTown',0,1,1,35,19,'Route110')
 finishRow('VerdanturfTown',0,2,1,33,24,'Route110')
 // The League's outermost steps continue across the cropped map edge.
 // Complete the diagonal on the regional copy, above the flower ledges.
 finishRow('EverGrandeCity',38,0,1,39,0)
 finishRow('EverGrandeCity',37,1,2,39,0)
 finishRow('EverGrandeCity',36,2,1,39,0)
 finishRow('EverGrandeCity',37,2,1,37,21,'Route110')
 // The east Safari wall leaves just one tile for a two-tile tree.
 // End the grove one tile earlier, then let it widen below the wall.
 finishRow('SafariZone',119,21,1,6,0)
 for(let y=22;y<=29;y++)finishRow('SafariZone',119,y,1,11,0,'Route101')
 // The last tree on Route 115 starts again one row lower in Rustboro.
 finishRow('Route115',38,78,1,2,1,'Route101')
 finishRow('Route115',39,78,1,7,1,'Route101')
 finishRow('Route115',38,79,2,11,0,'Route101')
 // Only the bases survive under the museum fence and beside the store.
 // Leave a strip of grass between the complete trees and the buildings.
 for(const [x,n] of [[4,4],[15,8],[32,2]])finishRow('LilycoveCity',x,0,n,11,0,'Route101')
 // The southern margins of both maps include bright tips in the
 // bottom four pixels of trunks, even where no tree continues below.
 for(const [file,x,y,n] of [['Route116',30,19,4],['Route116',44,19,8],['SafariZone',104,79,6]]){
  const g=edge(file)
  for(let i=0;i<n;i++)g.drawImage(find('Route101').img,40,28,16,4,(x+2*i)*16+8,y*16+12,16,4)
 }
 // Route 116's grass at x=22..25 includes two crowns baked into its
 // southern edge. The clearing below has no matching trunks.
 finishRow('Route116',22,19,4,23,18)
 // Only half a trunk shows on each side of the Safari gate.
 finishRow('SafariZone',80,79,1,2,1,'Route101')
 finishRow('SafariZone',86,79,1,3,1,'Route101')
 // The adjoining region may start at the canvas edge. Clipping
 // keeps each half of a split crown on the canvas that owns it.
 const tree=find('LittlerootTown').img
 for(const [file,x,y,n] of [
  ['SafariZone',119,30,1],['SafariZone',86,80,2],['Route115',38,80,1],
  ['LilycoveCity',19,1,2],['LilycoveCity',32,1,1],
  ['Route116',14,20,4],['Route116',26,20,1],['Route116',62,20,9],['PetalburgCity',0,30,15]
 ])treeTips(edge(file),tree,x,y,n)
 const views=new Map([[city,caldera.view]])
 function view(a,x,y,w,h,owns){
  views.set(a,{x:x*16,y:y*16,w:w*16,h:h*16,contains:(u,v)=>owns(Math.floor(u/16),Math.floor(v/16))})
 }
 // Painted cliff joins extend onto the station and Route 112.
 // Keep the original music and selection boundaries on both sides.
 const onPass=(x,y)=>{
  const left=y<42?133:y<45?132:131
  const right=y<46?150:y<52?153:y<57?159:168
  return pass.contains(x,y)&&x>=left&&(x<=right||y===51&&x===157)
 }
 view(chimney,88,14,112,62,(x,y)=>!onPass(x,y)&&(crater(x,y)||summit(x,y)))
 view(jagged,125,34,48,37,onPass)
 view(pyre,420,100,40,40,(x,y)=>island.contains(x-420,y-100)||x===442&&y===129)
 // Story actors appear only in All events. When two events occupy
 // one tile, draw the first one instead of stacking their sprites.
 const actors=[]
 function project(a,x,y,keep){
  const occupied=new Set()
  const objects=a.objects.filter(o=>{
   if(!keep(o))return false
   const key=o.y*256+o.x
   if(occupied.has(key))return false
   occupied.add(key)
   return true
  })
  actors.push({...a,x:x*16,y:y*16,objects})
 }
 // Keep the summit parties and the meteorite ledge together. The
 // western path and the group below the steps retain their old anchors.
 const onRim=o=>o.x>=11&&o.y<=16
 project(chimney,91,22+craterDrop,onRim)
 project(chimney,91,22,o=>o.y<22&&!onRim(o))
 project(chimney,120,-5,o=>o.y>=25)
 // The shortened lower bend replaces the camper's and item ball's tiles.
 project(jagged,127,31,o=>!(o.x===16&&o.y===35||o.x===23&&o.y===24))
 // The west grass plot is stamped separately from the main summit.
 const westPlot=o=>o.x>=10&&o.x<=12&&o.y>=4&&o.y<=5
 project(pyre,417,107,o=>!westPlot(o))
 project(pyre,420,110,westPlot)
 project(city,caldera.x,caldera.y,()=>true)
 return {views,surface,actors,pass,caldera,swimmers:caldera.swimmers}
}


// The cable station retains the original alignment with Route 112.
const toe=y=>Math.round(119+.038*(y-36)**2+1.6*wave(120,y))
const summit=(x,y)=>x>=116&&x<160&&y>=20&&y<60&&x>=toe(y)
// Close the diagonal under the cable station on the summit's native grid.
// The slash and underscore follow the thin back edge of the first step.
const stationSlope=[
 [128,'/__'],
 [128,'|/_'],
 [128,'||'],
 [128,'|L--'],
 [127,'.L-p'],
 [126,'....|'],
 [125,'.....|'],
 [124,'Lp....L'],
 [125,'L-p...'],
 [127,'Lp..'],
 [128,'L-p'],
 [130,'L']
]
function paintSummit(peak,g,tile,x,y){
 const u=x-120,v=y+5
 const mt=(a,b)=>g.drawImage(peak,a*16,b*16,16,16,x*16,y*16,16,16)
 if(x>=129&&y<36){
  // The cable leaves the peak at row 618 and Route 112 begins at 540.
  const dy=v>=33&&v<=38?2:0
  mt(u,v-dy/16)
  return
 }
 if(x>=129&&y===36){
  // Finish the station face on its own grid. The last row of the
  // capture begins ten pixels early west of the steps, nine to the east.
  // Change grids on flat ground or a straight wall, never across a turn.
  const edge='.|tt.tL----  ------JrJ...:.t:::'[u-9]
  const [col,row]=edge===' '?[u,41]:ridgeTiles[edge]
  if(edge==='|'||edge===':')mt(col,row)
  else mt(16,18)
  g.drawImage(peak,col*16,row*16-9,16,16,x*16,y*16-(u<15?10:9),16,16)
  return
 }
 if(y>=41&&y<41+stationSlope.length){
  const [left,line]=stationSlope[y-41]
  const donor=slopeTiles[line[x-left]]
  if(donor){
   if(!summit(x,y+1))tile('Route103',39,0,x,y)
   else mt(16,18)
   const [col,row,crop=9]=donor
   // The two inner turns meet the pass on its whole-tile grid.
   // The outer diagonal still lines up with the crater to the west.
   if(x>=128&&y<=49)mt(col,row-crop/16)
   else g.drawImage(peak,col*16,row*16-crop,16,16,x*16,y*16-9,16,16)
   return
  }
 }
 mt(16,18)
}

// The height field only paints generated ground. Samples just across
// each boundary tell the corner pass which native faces continue.
function alignLedges(heights,index){
 // Leave a grass verge below Lavaridge. Let the usual corner pass
 // turn the pale ridge back around the two lower volcanic shelves.
 for(let x=138;x<=165;x++){
  heights[index(x,81)]=0
  heights[index(x,82)]=Number(x>=147&&x<=155)
 }
 // The eastern edge of Route 111 narrows as it dips towards Mauville.
 const wall=[[14,242],[23,244],[38,242],[49,241],[62,243],
  [87,242],[99,241],[111,243],[128,241],[134,240]]
 for(let y=0;y<134;y++){
  const [,reach]=wall.find(([end])=>y<end)
  for(let x=239;x<=reach;x++)heights[index(x,y)]=y<46?4:y<128?3:y<131?2:1
 }
 // Carry Route 114's outer terrace around the ash hollow below Fallarbor.
 // Include the last native column so its eastern edge stays open.
 for(let y=26;y<47;y++){
  const end=y<28?81:y<31?83:y<34?85:87
  for(let x=79;x<=end;x++)heights[index(x,y)]=1
  if(y>=32&&y<=33)for(let x=90;x<=92;x++)heights[index(x,y)]=1
 }
 // Taper the eastern flank of Route 114 into its two rear ledges.
 for(let y=47;y<80;y++){
  heights[index(79,y)]=y<54?1:2
  if(y>=54)heights[index(80,y)]=heights[index(81,y)]=2
 }
 for(let y=31;y<35;y++)heights[index(40,y)]=1
 // The two western walls turn east towards Meteor Falls.
 for(let y=35;y<=40;y++)for(let x=20;x<=40;x++){
  const lower=y<37?23:20,upper=y<38?29:26
  heights[index(x,y)]=1+Number(x>=lower)+Number(y>=36&&x>=upper)
 }
 // Hold the lower shelf through both bends above Route 115.
 for(let y=79;y<=87;y++)for(let x=39;x<=79;x++){
  const edge=65+Math.floor((y-79)/2)
  const inner=x<45?83:x<51?84:85
  const outer=x>=47&&x<54?87:86
  if(x<=edge&&y<=outer)heights[index(x,y)]=y<=inner&&x<edge?5:4
  else heights[index(x,y)]=3
 }
 // The cave is a separate layer. Turn the inner ledge to its east and
 // carry Route 116's stepped ridges up the sides of the south entrance.
 for(let y=104;y<113;y++)for(let x=94;x<=123;x++){
  heights[index(x,y)]=Math.min(1,heights[index(x,y)])
 }
 const rusturf=[
  [[84,139],[89,93],[124,127]],
  [[83,139],[87,94],[123,128]],
  [[82,139],[85,95],[122,130]],
  [[81,139],[84,136],[88,94],[124,131]],
  [[81,139],[83,138],[86,135],[89,95],[123,132]],
  [[81,139],[82,139],[85,136],[88,134],[124,132]],
  [[81,139],[82,139],[84,136],[87,135],[123,133]]
 ]
 for(let y=113;y<=120;y++){
  const tiers=rusturf[Math.min(6,y-113)]
  for(let x=81;x<=139;x++)heights[index(x,y)]=tiers.filter(([l,r])=>x>=l&&x<=r).length
 }
 // The northern Safari shelves step up from the left. The highest
 // seven faces turn down the east margin and end on native front rows.
 for(let x=408;x<=530;x++){
  const steps=1+Number(x>=409)+Number(x>=413)+Number(x>=424&&x<=452)+
   Number(x>=485)+Number(x>=493&&x<=511)+Number(x>=514)+Number(x>=518)
  for(let y=-26;y<=-20;y++){
   if(y<-22&&x<410)continue
   const i=index(x,y)
   if(x<507&&y<-23){
    if(x<=422||x>=498)heights[i]=Math.min(1,heights[i])
    if(y===-24&&x>=451&&x<=454)heights[i]=2
    continue
   }
   heights[i]=Math.min(steps,531-x,y+(x<507?25:27))
  }
 }
 const safariSteps=[-17,-8,-5,-2,-1,0,7]
 for(let y=-20;y<=7;y++)for(let x=523;x<=530;x++){
  const end=y<=-11?530:y<=-3?529:y<=-1?528:527
  heights[index(x,y)]=Math.max(0,Math.min(end-x+1,safariSteps.filter(last=>y<=last).length))
 }
 // Follow the tree line above Route 119's west wall. Only the two
 // native front rows need a separate corner below this shelf.
 for(let y=66;y<=71;y++)for(let x=273;x<=280;x++){
  if(y<68&&x>=278)continue
  heights[index(x,y)]=1
 }
 // Continue the faces across the join east of Route 119.
 for(let y=30;y<=40;y++)for(let x=319;x<=325;x++){
  const end=y<32?321:y<35?322:y<38?324:325
  if(x<=end)heights[index(x,y)]=y>=31&&y<=33&&x<=321?3:2
 }
 // The right halves of Route 115's trees sit in front of this wall.
 for(let y=91;y<=97;y++)heights[index(40,y)]=0
 // Route 119's forest is at the foot of the ridge. Sample the native
 // trees at ground level, then let the wall step inland around them.
 for(let y=34;y<70;y++){
  if(y!==40)heights[index(319,y)]=Number(y<40)
  const inset=y<44?0:y<48?2:y<51?3:y<55?1:y<60?0:y<64?2:y<67?1:0
  for(let x=320;x<320+inset;x++)heights[index(x,y)]=0
 }
 for(let y=87;y<=93;y++)heights[index(280,y)]=0
 // The hand-placed front below Route 120's trees crosses the east
 // wall at row 95. Keep the underlying wall straight on both sides.
 for(let y=78;y<=100;y++)heights[index(360,y)]=0
 for(let x=360;x<=368;x++)heights[index(x,100)]=0
 // The tops of Route 111's northern cliffs need a rim above their first row.
 for(let x=200;x<240;x++){
  const depth=x<204?2:x<210?1:x<214?2:x<219?1:x<227?2:x<234?1:3
  for(let y=-depth;y<=0;y++)heights[index(x,y)]=1
 }
 // Keep adjacent steps a tile apart at the two bends on the ravine.
 heights[index(89,57)]=1
 heights[index(91,67)]=1
 heights[index(96,55)]=2
 // Lower the tip of Route 103 into the main rim, clear of the beach.
 heights[index(160,207)]=heights[index(161,207)]=0
 // Carry the tiers above the Route 103 riverbank back from the cut.
 for(let y=214;y<=220;y++)for(let x=160;x<=195;x++){
  const d=Math.max(0,218-y)
  const tip=x>=160+d&&x<=167-d
  if(tip)heights[index(x,y)]=2+Number(y>=216&&x>=162+d)
  if(x>=169+d&&y>=216&&x<=Math.min(195,y-23))heights[index(x,y)]=2
 }
 // Take the second wall on Route 132 down in steps before the forest.
 const shelf=[[476,302],[481,303],[486,304],[492,306],[495,304],
  [499,302],[506,301],[513,302],[516,301]]
 for(let x=472;x<516;x++){
  const [,end]=shelf.find(([edge])=>x<edge)
  for(let y=299;y<=end;y++)heights[index(x,y)]=2
 }
}

// Two full canvases per changed chunk would add nearly 300 MB. Keep
// one canvas and save just the changed blocks for each comparison state.
// Each layer still has its own animation plan and playback cache.
function shareHabitatCanvas(base,rich,blocks,stride,origin){
 const image=rich.img
 const ctx=image.getContext('2d')
 // Terrain painting used world coordinates. Copies use local canvas pixels.
 ctx.resetTransform()
 const sheet=document.createElement('canvas')
 const unit=64,cols=Math.min(16,blocks.size),rows=Math.ceil(blocks.size/cols)
 sheet.width=cols*unit
 sheet.height=2*rows*unit
 const atlas=sheet.getContext('2d')
 const rects=[]
 for(const key of blocks){
  const x=key%stride*unit-base.x,y=(Math.floor(key/stride)+origin)*unit-base.y
  const u=rects.length%cols*unit,v=Math.floor(rects.length/cols)*unit
  atlas.drawImage(base.img,x,y,unit,unit,u,v,unit,unit)
  atlas.drawImage(image,x,y,unit,unit,u,v+rows*unit,unit,unit)
  rects.push([x,y,u,v])
 }
 base.img.width=0
 let current=rich
 for(const layer of [base,rich]){
  Object.defineProperty(layer,'img',{get(){
   if(current!==layer){
    const shift=layer===rich?rows*unit:0
    for(const [x,y,u,v] of rects)ctx.drawImage(sheet,u,v+shift,unit,unit,x,y,unit,unit)
    current=layer
   }
   return image
  }})
 }
 return sheet.width*sheet.height
}
export function hoennTerrain(areas,peak,pass,caldera,faraway,pilots,excluded){
 const width=800,height=416,north=-40
 const {ax:fx,ay:fy}=faraway
 const index=(x,y)=>(y-north)*width+x
 const blocked=new Uint8Array(width*(height-north))
 function reserve(l,t,w,h){
  for(let y=t;y<t+h;y++)blocked.fill(1,index(l,y),index(l+w,y))
 }
 for(const a of areas)reserve(a.x/16,a.y/16,a.w/16,a.h/16)
 for(const rect of southwestBounds)reserve(...rect)
 const vacant=(x,y)=>x>=0&&y>=north&&x<width&&y<height&&!blocked[index(x,y)]
 const levels=new Uint8Array(width*(height-north)),heights=new Uint8Array(width*(height-north))
 for(let y=north;y<height;y+=2)for(let x=0;x<width;x+=2){
  if(!dry(x+1,y+1)&&!faraway.onCoast(x,y))continue
  const h=relief(x+1,y+1)
  for(const i of [0,1,width,width+1]){
   levels[index(x,y)+i]=8
   heights[index(x,y)+i]=h
  }
 }
 northMouth(levels,index)
 // Keep a strip of grass between the League's staircase of cliff caps
 // and the beach, tapering into the last shelf at (799,178).
 for(let y=173;y<178;y++)levels.fill(8,index(794,y),index(y+622,y))
 const at=(x,y)=>levels[index(Math.min(width-1,Math.max(0,x)),Math.min(height-1,Math.max(north,y)))]
 for(let k=1;k<=4;k++)for(let y=north;y<height;y++)for(let x=0;x<width;x++){
  if(at(x,y)===8&&Math.min(at(x-1,y),at(x+1,y),at(x,y-1),at(x,y+1))<k)levels[index(x,y)]=k
 }
 // Extend the beach seaward without shifting the ash bank or its trees.
 for(let y=-18;y<6;y++)for(let x=12;x<50;x++){
  if(!at(x,y)&&at(x,y+2))levels[index(x,y)]=1
 }
 // Join Route 103's exact width and carry its banks upstream. Keep
 // Meteor Falls' olive rock and Route 113's ash trees on the same ridge.
 const spur=(x,y)=>y>=26&&y<32&&x>=Math.min(36,63-y)&&x<=40
 const shoulder=(x,y)=>y>=32&&y<=40&&x<40&&x>=Math.max(16,54-y)&&
  (x>=30||y>=(x>=26?34:33))
 const meteor=(x,y)=>spur(x,y)||shoulder(x,y)||x<80&&y<101+Math.round(wave(x,y)*2)&&y>36&&x>=(y<40?18:y<80?16:0)||x>=80&&x<88+wave(x,y)*2&&y>46&&y<82
 const ash=(x,y)=>x>=80&&x<126&&y>=18&&y<27+Math.round(wave(x,y)*2)
 for(let y=north;y<height;y++)for(let x=0;x<width;x++){
  const i=index(x,y)
  if(y<0&&x<400){
   if(x>=98&&x<240&&y>=-9+wave(x,y)){
    const summit=-5+Math.round(2.5*Math.sin(x*.15)+wave(x,y))
    heights[i]=y<=summit&&x>115?1:0
   }
  }
  if(x>=400&&x<531&&y>=-40&&y<70){
   heights[i]=0
   if(y<=-20&&y>=-26+wave(x,y)&&x>=410&&x<526)heights[i]=1+Number(y<-23+wave(x,y)&&x<518)
   if(x>=524&&y<6+wave(x,y)&&x<528)heights[i]=1
  }
  if(meteor(x,y))heights[i]=Math.max(1,heights[i])
  // Step the pink ridge back above Route 114 before the wooded ravine.
  if(x>=86&&x<=90&&y>=(x<88?45:47)&&y<50&&heights[i]>1)heights[i]=1
  if(x>=fx&&x<fx+34&&y>=fy-4&&y<fy){
   if(x<fx+6||x>=fx+29)heights[i]=1
   if(y>=fy-2)levels[i]=x===fx||x===fx+33?Number(y===fy-2):8
  }
  if(ash(x,y)||fallarbor(x,y)||x>=6&&x<16&&y>=34&&y<48)heights[i]=0
  if(y>=30&&y<33&&x>=18&&x<28)levels[i]=0
  // Carry the ridge under the west edge of Route 114.
  if(x>=36&&x<=40&&y>=24&&y<28){levels[i]=8;heights[i]=1}
  // Leave a wooded ravine between the two distinct rock palettes.
  if(x>=40&&x<118&&y>=48&&y<120&&!meteor(x,y)){
   for(let v=-3;v<=3;v++)for(let u=-3;u<=3;u++){
    if(meteor(x+u,y+v))heights[i]=0
   }
  }
  if(x>=24&&x<40&&y>=356&&y<366){
   if(x>=28&&y<364)heights[i]=1
   if(x>=26&&x<28)levels[i]=x-25
  }
  // Match Route 123's tree line, the palm beach south of Route 107
  // and the small bay at the southern edge of Route 118.
  if(x>=406&&x<415&&y>=139&&y<=140){levels[i]=8;heights[i]=0}
  if(x===415&&y>=138&&y<140)levels[i]=1
  if(x>=80&&x<=88&&y>=379&&y<=381)levels[i]=2
  if(x>=290&&x<=296&&y===159)levels[i]=0
  if(x>=290&&x<=296&&y===160)levels[i]=1
  // Tuck the east edge of the grass one tile under Granite Cave.
  if(x>=(y<364?40:39)&&x<80&&y>=356&&y<390&&levels[i])levels[i]=Math.min(2,levels[i])
  if((x>=2&&x<16&&y>=37&&y<42)||(x>=8&&x<16&&y>=34&&y<38))levels[i]=8
  if(x>=16&&x<40&&y>=34&&y<40&&x>=18+Math.max(0,38-y))heights[i]=1
  if(x>=240&&x<244&&y<134)heights[i]=Math.max(1,heights[i])
  if(x>=196&&x<200&&y>=210&&y<218)levels[i]=0
  if(x>=144&&x<146&&y>=212&&y<220){levels[i]=8;heights[i]=0}
  if(x>=546&&x<554&&y>=65&&y<72)heights[i]=1
  if(x>=464&&x<468&&y>=149&&y<158)levels[i]=8
  if(y>=214&&y<222&&x>=140&&x<146)levels[i]=8
  if(y>=212&&y<222&&x>=158&&x<166){levels[i]=8;heights[i]=1}
  if(y>=218&&y<222&&x>=158&&x<200){levels[i]=8;heights[i]=1}
  // Match Route 110's shoreline in the adjacent elevation samples.
  if(y===218&&x>=196&&x<200)levels[i]=1
  if(y===218&&x===200)levels[i]=0
  if(x===200&&y>=219&&y<=223){heights[i]=1;levels[i]=8}
  // Match Route 112's southern edge. Its two rocky terraces begin
  // at columns 183 and 189, with trees west of the lower terrace.
  if(y===79&&x>=180&&x<200)heights[i]=x<183?0:x<189?1:2
  if(y>=80&&y<84&&x>=180&&x<190){
   const foot=y<82?182:180,upper=y<82?187:186
   heights[i]=x<foot?0:x<upper?1:2
  }
  // Sample the western wall of Route 111 and carry its three tiers
  // around the Day Care. The original faces end on rows 125, 128 and 130.
  if(x===200&&y>=80&&y<101)heights[i]=2
  if(x>=168&&x<=200&&y>=101&&y<140){
   if(y>=118){
    const foot=y<120?192:y<122?195:y<=130?197:201
    heights[i]=Number(x>=foot)
   }
   const middle=y<108?192:y<112?193:y<118?194:y<120?195:y===120?197:198
   const high=y<103?195:y<108?194:y<112?196:y<118?197:y<120?198:199
   if(y<=125&&x>=high)heights[i]=3
   else if(y<=128&&x>=middle)heights[i]=2
  }
  if(x>=46&&x<80&&y>=114&&y<120)heights[i]=0
  // Leave one row for tree crowns above Route 118's western edge.
  if(y===139&&x>=240&&x<=241)heights[i]=0
  if(y>=158&&y<164&&x>=120&&x<200)heights[i]=0
 }
 alignLedges(heights,index)
 const altitude=(x,y)=>at(x,y)>2?heights[index(x,y)]||0:0
 // Last tree on each column of the north lake, from x=279 to 300.
 const northTreeline=[-15,-15,-15,-17,-20,-22,-22,-24,-25,-25,-26,-26,-26,-27,-28,-29,-29,-27,-23,-21,-17,-16]
 const grove=(x,y)=>{
  // The volcanic shelf replaces the ground above the verge.
  // Never start a conifer there and leave its trunk below the cliff.
  if(y>=80&&y<=81&&x>=139&&x<=166)return false
  // Keep the banks clear and let the tree line follow the water.
  if(y<0&&y>=-32&&x>=272&&x<=301){
   // The north bank and the waterfall apron cover the next tile.
   if(x===283&&y>=-19||x===288&&y===-2)return false
   if(x>=279&&x<=300&&y<=northTreeline[x-279]&&at(x,y)>2)return true
   if(y<-16&&x>=284)return false
   if(y>=-16&&x>=294&&x<=299)return false
   if(y>=-16&&y<=-3&&x>=278&&x<=293)return false
   if(y>=-7&&y<=-2&&x<=287)return false
  }
  if(x>=170&&x<200&&y>=122&&y<140&&(x<=197||y>=137))return false
  if(at(x,y)<3||altitude(x,y)||fallarbor(x,y)||ashCoast(x,y)||gate(x,y)||gate(x,y-1)||gate(x,y-2))return false
  // The eastern end of Route 123 opens into tall grass by the sea.
  if(x>=460&&x<467&&y>=147&&y<=164){
   const reach=y<150?4:y<153?5:y<156?2:y<159?4:y<161?2:1
   if(x<460+reach)return true
  }
  if(y>=134&&y<140&&x>=348&&x<376&&y>=137+Math.round(2*Math.cos((x-354)*.5)))return true
  // Taper Routes 117 and 123 below the last native crowns. Keep the
  // small clearing at 362–367 open below Route 123's short trees.
  if(y>=160&&y<168&&(x>=120&&x<200||x>=320&&x<460&&(x<362||x>=368))){
   const run=4+Math.round(1.7*Math.sin(x*.33)+1.2*Math.sin(x*.88))
   if(y<160+Math.max(2,run))return true
  }
  if(x>=400&&x<=528&&y>=58&&y<=80&&Math.abs(wave(x,y))<1.6)return true
  if(x>=fx+1&&x<=fx+33&&y>=fy-29&&y<=fy)return true
  if(x>=96&&x<120&&y>=224&&y<238&&Math.hypot((x-108)*.7,y-231)<4.8+.8*wave(x,y))return false
  if(x>=2&&x<16&&y>=37&&y<=40||ash(x,y)||x>=40&&x<120&&y>=226||x<146&&y>=216&&y<226||x<46&&y>=118&&y<=232)return true
  // Bright outer trees meet the shaded forest on the same crown grid.
  if(x>=40&&x<106&&y>=168&&y<230){
   for(const i of [-2,0,2])for(const j of [-2,0,2])if(shaded(x+i,y+j))return true
  }
  const density=wave(x,y)+.8*Math.sin(.53*x-.47*y)+Math.sin(.067*x+.041*y)
  return density>(x>277&&x<425&&y<158?-1.35:-.65)
 }
 // Step the forest boundaries in whole 2×2 broadleaf crowns. Each entry
 // gives the first conifer column for two rows south of Verdanturf.
 const verdanturfEdge=[118,116,116,114,116,118,116,116,118,120,122,124,126,130,132,132,136,140,146]
 // Route 120 leaves only four columns before the Safari Zone. Bring
 // its wider trees west in groups, leaving the Route 121 join intact.
 const safariEdge=[398,396,396,398,400,398,398,396,398,400,400,402,402,400,400,402,404,402,400,400,
  400,402,402,400,402,404,404,402,400,402,402,400,400,402,404,402,400,400,402,402,
  400,400,402,402,400,400,402,404,404,404]
 const big=(x,y)=>{
  if(y<80&&x>=396){
   const edge=y<-20?398:safariEdge[(y+20)>>1]
   return x>=edge&&!faraway.onCoast(x,y)
  }
  // The islet south of Route 108 has one continuous broadleaf grove.
  if(y>=384&&x>=106&&x<164)return true
  if(y<102||x>=146)return false
  if(y<142)return x<120
  if(y<180)return x<verdanturfEdge[(y-142)>>1]
  return true
 }
 // The shaded forest paints its own crowns. Leave the sunlit grove
 // behind the Lilycove rooftop one complete tree above the railing.
 const canopy=(x,y)=>!shaded(x,y)&&!(x>=498&&x<508&&y===62)&&!(x>=502&&x<512&&y>=66&&y<=70)&&
  big(x,y)&&grove(x,y)&&grove(x+1,y)&&grove(x,y+1)&&grove(x+1,y+1)
 const cliffInside=[['Route110',34,21],['Route110',35,21],['Route110',37,21],
  ['Route103',38,0],['Route103',39,0],['Route103',79,0],
  ['Route103',40,0],['Route103',74,0],['Route103',47,0]]
 const olive=[['Route114',22,38],['Route114',7,34],['Route114',11,34],
  ['Route114',33,32],['Route114',0,23],['Route114',16,46],
  ['Route114',22,39],['Route115',18,40],['Route114',23,39]]
 const oliveInside=[[37,28],[1,27],[0,25],[37,29],[0,23],[0,26],[29,51],[4,44],[2,41]]
 // Inner bends in order of the lower diagonal (NW, NE, SW, SE).
 const cliffBends=[['Route110',35,20],['Route110',4,61],['Route103',41,0],['Route103',46,0]]
 const oliveBends=[['Route114',36,27],['Route114',0,22],['Route114',31,51],['Route114',1,41]]
 const shoal=(x,y)=>y===257&&(x>=526&&x<533||x>=536&&x<541)
 const outcrop=(x,y)=>x>=fx+34&&x<fx+39&&y>=fy+31&&y<fy+42
 const shop=(x,y)=>x>=503&&x<512&&y>=66&&y<70
 // Close Lilycove's hideout with the submerged cliff and reef on
 // Route 128. Parentheses are the submerged bends, < and > are
 // exposed walls. The fifth row meets the original map at y=70.
 const reefTiles={
  A:[22,4],'-':[23,4],B:[28,4],a:[22,5],b:[28,5],L:[21,6],'.':[23,5],
  '(':[24,5],')':[27,5],'=':[25,5],'~':[67,0],'+':[14,0],
  '<':[13,1],'>':[15,0],R:[27,6]
 }
 const reefRows=[
  '    A----B',
  '   Aa(==)bB',
  '  Aa(~++>)bB',
  '  L(<+++>>)b--B',
  ' A(<<+++>>R...bB'
 ]
 const hideout=(x,y)=>x>=544&&x<560&&y>=65&&y<70
 const terrainTile=(x,y)=>pass.contains(x,y)||crater(x,y)||summit(x,y)||eastSeam(x,y)||centralSeam(x,y)||shop(x,y)||hideout(x,y)||outcrop(x,y)||shoal(x,y)
 // A generated cliff shows one tier per tile. Taper high faces toward
 // their lower neighbours. Keep enough room for both sides of each turn.
 // Each pass can only lower a tier, so even nested corners settle.
 // Original map elevations and bespoke landmark faces are independent.
 const ridge=(x,y)=>vacant(x,y)&&!terrainTile(x,y)&&!caldera.shelf(x,y)
 const slopes=[]
 for(let y=north;y<height;y++)for(let x=0;x<width;x++){
  if(heights[index(x,y)]&&at(x,y)>2&&ridge(x,y))slopes.push([x,y])
 }
 let changed
 do{
  changed=false
  for(const [x,y] of slopes){
   const i=index(x,y),z=heights[i]
   if(!z)continue
   const w=altitude(x-1,y),e=altitude(x+1,y),n=altitude(x,y-1),s=altitude(x,y+1)
   const support=Math.max(
    Math.min(w,n,altitude(x-1,y-1)),Math.min(e,n,altitude(x+1,y-1)),
    Math.min(w,s,altitude(x-1,y+1)),Math.min(e,s,altitude(x+1,y+1)))
   let h=Math.min(z,support)
   if(h>w+1&&ridge(x-1,y))h=w+1
   if(h>e+1&&ridge(x+1,y))h=e+1
   if(h>n+1&&ridge(x,y-1))h=n+1
   if(h>s+1&&ridge(x,y+1))h=s+1
   // A diagonal two-tier drop forces two turns into the same tile.
   if(h>1)for(const dx of [-1,1])for(const dy of [-1,1]){
    const corner=altitude(x+dx,y+dy)
    if(h>corner+1&&ridge(x+dx,y+dy))h=corner+1
   }
   if(h<z){heights[i]=h;changed=true}
  }
 }while(changed)
 // The edge of a map can split a conifer halfway through its crown.
 // Each run lists the upper row and inclusive columns where the two
 // tiles belong together. Only use forest density on generated ground.
 const coniferEdges=new Set()
 function join(y,left,right){
  for(let x=left;x<=right;x++){
   coniferEdges.add(index(x,y))
   coniferEdges.add(index(x,y+1))
  }
 }
 // Route 119, Fortree and Route 120. Keep the gaps for the river and huts.
 join(-1,280,294);join(-1,299,350);join(-1,354,399)
 join(19,320,359)
 join(39,2,15) // Route 115
 join(79,177,182);join(79,400,403) // Routes 112 and 121
 // North of Routes 117, 118 and 123, up to the Day Care and riverbanks.
 join(139,140,170);join(139,240,244);join(139,254,259);join(139,270,278);join(139,320,414)
 // Verdanturf and the southern edge of the same routes. Route 117's
 // grass-backed crowns (0x25) continue into the same foliage as 0x0F.
 join(159,120,199);join(159,298,459)
 const conifer=(x,y)=>coniferEdges.has(index(x,y))||
  vacant(x,y)&&!big(x,y)&&!ash(x,y)&&grove(x,y)
 const openSea=(x,y)=>!(x>=258&&x<=315&&y>=-34&&y<0)&&vacant(x,y)&&!at(x,y)&&!terrainTile(x,y)&&!caldera.shelf(x,y)
 // Collect cross-chunk features once. Apply them after the forest pass
 // so neither canopies nor surf patches can overwrite a bank.
 const donors=[...areas,caldera.city,faraway.forest,pass.source,{file:'MtChimney-Peak',img:peak}]
 const stamps=[...caldera.extension]
 const stamp=(...args)=>stamps.push(args)
 // Carry Jagged Pass's eastern turns to Route 112 without moving the
 // station's clickable boundary or the actors on the pass.
 stamp('JaggedPass',24,10,151,41,6,5)
 stamp('JaggedPass',27,15,154,46,3,6)
 // Align ledges with the adjoining map's edge. A/B are the two
 // back corners, L/J the front, and pqrs the four inside turns.
 const contour=(x,y,row,oliveRock=false,down=false)=>{
  for(let i=0;i<row.length;i++){
   const j='A-B|.!L=Jpqrs'.indexOf(row[i])
   if(j<0)throw Error('Unknown ledge tile '+row[i])
   const src=j>=9?(oliveRock?oliveBends:cliffBends)[j-9]:
    oliveRock?['Route114',...oliveInside[j]]:cliffInside[j]
   stamp(...src,x+(down?0:i),y+(down?i:0))
  }
 }
 // Return both upper terraces into Route 114's southern ridge.
 contour(80,28,'B!',true,true)
 contour(80,30,'q-B',true)
 contour(82,31,'!!',true,true)
 contour(82,33,'q-B',true)
 contour(84,34,'!!!',true,true)
 contour(84,37,'qB',true)
 contour(85,38,'!!',true,true)
 contour(83,40,'s=J',true)
 contour(83,41,'!!!!',true,true)
 contour(82,45,'sJ',true)
 contour(82,46,'!!!',true,true)
 contour(80,49,'qB!',true)
 contour(81,50,'!!!!q',true,true)
 contour(82,50,'q-A--B',true)
 contour(80,32,'B!!',true,true)
 contour(80,35,'q-B',true)
 contour(82,36,'!!!',true,true)
 contour(80,39,'s=J',true)
 contour(80,40,'!!!!!!!!!',true,true)
 // Stagger the three right walls at Route 111's northern and southern turns.
 contour(240,0,'--B')
 contour(240,1,'-B!')
 contour(240,2,'B!!')
 contour(240,126,'!!')
 contour(240,127,'J!')
 contour(240,128,'sJ')
 stamp('Route110',38,18,240,134)
 stamp('Route103',49,6,240,135)
 stamp('Route103',51,5,240,136)
 contour(199,80,'.')
 // Close the two cropped fronts at the Route 119 forest margins.
 contour(279,69,'L')
 contour(279,71,'s')
 stamp('Route110',35,18,320,30)
 contour(320,31,'|..')
 contour(320,32,'|..')
 contour(320,33,'J..')
 stamp('Route110',35,18,320,34)
 contour(321,34,'-B')
 contour(320,40,'L')
 stamp('Route110',35,18,320,41)
 // Continue the Rusturf and Meteor Falls ledges past the map edge.
 contour(140,122,'A||||||L',false,true)
 contour(65,80,'.',true)
 contour(65,81,'-',true)
 contour(78,80,'s=',true)
 // Join the two spurs over Route 103 above the native south-facing wall.
 contour(165,216,'-B')
 contour(165,217,'.q----p')
 contour(165,218,'--B.A----------------------')
 contour(165,219,'..!')
 contour(193,219,'--B')
 contour(199,219,'B')
 // Close the short fronts under Route 120’s trees and lake.
 contour(355,91,'A---B')
 contour(355,92,'|')
 contour(355,93,'L=r')
 contour(357,94,'|')
 contour(357,95,'L==')
 contour(396,103,'Ls')
 contour(397,104,'!')
 // Turn the rim under Route 120's last tree into the western lake bank.
 for(let x=366;x<=368;x++)stamp('Route110',36,18,x,101)
 stamp('Route110',35,18,369,100)
 contour(369,101,'p')
 stamp('Route110',36,18,400,100)
 for(let x=402;x<=403;x++){
  stamp('Route103',x===402?40:47,0,x,100)
  stamp('Route103',51,5,x,101)
 }
 // Join the Safari Zone's rear lip and grass-side foot.
 contour(493,-21,'A-----------------B')
 contour(524,1,'r')
 for(let y=2;y<=7;y++)stamp('Route110',35,19,524,y)
 // Follow the sides of the League roof, then turn into the west face.
 contour(772,174,'B!!!!!',false,true)
 contour(783,174,'q')
 contour(784,178,'A-----B')
 contour(784,179,'|.....!')
 contour(759,199,'A|L',false,true)
 contour(759,204,'A|||||||||||s',false,true)
 contour(759,217,'J')
 // Close the trees before the narrow rear rim above Route 131.
 for(let x=508;x<=509;x++)stamp('Route101',11,0,x,258)
 stamp('Route103',63,5,510,258)
 for(let x=508;x<=510;x++)stamp('Route110',x===510?38:36,18,x,259)
 // Turn the right edge of Route 131 towards the lower beach.
 contour(503,255,'A--B')
 contour(503,256,'|..!')
 contour(503,257,'|..!')
 contour(503,258,'|..!')
 contour(503,259,'L==J')
 contour(507,259,'q')
 contour(515,300,'.!')
 contour(516,301,'q')
 // Cap the upper Route 132 shelf above the sea.
 contour(470,259,'|.|...')
 contour(473,258,'---p')
 const paintFallarbor=fallarborPlateau(at,altitude,north)
 // Route 113's ash-backed cliff corners, edges and center in row order.
 const ashCliffs=[[88,0],[49,4],[51,4],[85,4],[89,1],[51,5],[85,5],[91,6],[51,8]]
 // West of Route 115 the native beach starts under two conifers.
 // Turn the low rock ledge across the tip and into the native wall.
 for(const x of [0,1])stamp('LittlerootTown',10,0,x,38)
 stamp('Route118',30,2.5,0,39,1,.5)
 stamp('Route118',31,2.5,1,39,1,.5)
 stamp('Route118',21,0,0,39.5,1,.5)
 stamp('Route118',29,0,1,39.5,1,.5)
 addWestWater(stamp)
 addRiver(stamp)
 addEastWater(stamp)
 addLandmarkRoofs(stamp)
 // Below Lavaridge, turn the red summit into a stepped front
 // before the paler mountains begin. Use Jagged Pass's matching
 // outside corners, inside corners and complete wall faces.
 const volcanicFace=(x,y,row)=>{
  for(let i=0;i<row.length;i++)stamp('JaggedPass',...passRock[row[i]],x+i,y)
 }
 stamp('Route112',25,8,139,77)
 stamp('JaggedPass',3,1,139,78)
 stamp('JaggedPass',3,1,139,79)
 volcanicFace(139,80,'|....r=============p.......r=========J')
 volcanicFace(139,81,'L====J')
 volcanicFace(158,81,'L=======J')
 // Finish the verge and start new trees below the eastern face.
 for(let x=145;x<158;x++)stamp('Route101',11,0,x,81)
 stamp('Route101',11,0,167,81)
 for(let x=168;x<=171;x++)stamp('Route103',51,5,x,81)
 // Close Route 112's last tree in front of the cliff's inside bend.
 stamp('Route103',63,5,182,80)
 // Finish the trees with Route 120’s cliffside trunks west of the lake.
 for(let x=360;x<=368;x++)stamp('Route120',0,94,x,100)
 for(let x=406;x<415;x++)stamp('Route103',51,5,x,139)
 for(let x=80;x<88;x++)stamp('Route106',78,14,x,380)
 // Continue Granite Cave's upper terrace from Route 106's last row.
 stamp('Route106',27,19,27,360,2,1)
 stamp('Route103',40,0,28,361,2,1)
 stamp('Route103',40,0,29,362)
 stamp('Route106',41,16,30,362,6,1)
 stamp('Route106',37,18,35,361,2,1)
 stamp('Route106',37,18,36,360,2,1)
 // Keep sand behind the outer faces and join both low ledges at the foot.
 stamp('Route106',27,19,27,361)
 stamp('Route104',4,40,27,362,2,1)
 stamp('Route106',51,17,27,363)
 stamp('Route104',4,40,28,363)
 stamp('Route106',49,16,29,363)
 stamp('Route106',51,17,28,364,2,1)
 stamp('Route118',29,0,29.5,364,.5,1,false)
 for(let y=360;y<363;y++)stamp('Route106',50,13,39,y)
 stamp('Route106',50,16,39,363,2,2)
 stamp('Route118',5.5,0,39,364,.5,1,false)
 // Round the cropped north bank of Route 103 where it meets the sand.
 stamp('Route103',26,15,146,211.5,.5,1)
 stamp('Route103',43.5,18,157.5,211.5,.5,1)
 stamp('MossdeepCity',52,4,158,211.5,.5,.5)
 // Close Route 132 against the water with its own northern corners.
 stamp('Route132',67,39,469,259)
 stamp('Route132',67,39,470,258,2,1)
 stamp('Route132',68,39,472,258)
 // Bend the beach into Route 110.
 stamp('MossdeepCity',73,8,196,217.5,.5,.5)
 stamp('MossdeepCity',72.5,8,199,218.5,.5,.5)
 stamp('Route109',33,32.5,199.5,218.5,.5,.5)
 // Stagger the rock faces into the north rows of Ever Grande.
 function terrace(x,y,bottom,east=false){
  stamp('Route110',east?37:34,21,x,y)
  for(let v=y+1;v<=bottom;v++)stamp('Route103',east?79:38,0,x,v)
 }
 for(let i=0;i<5;i++){
  terrace(761+i,178-i,179)
  terrace(792+i,175+i,179,true)
 }
 stamp('Route103',38,0,760,179)
 // Two generated shelves meet the water in the first source row of
 // Route 128 and the last of Route 132. Close their half-tile edges.
 stamp('Route118',20.5,2.5,758,219,.5,.5)
 stamp('Route118',30.5,2.5,758.5,219,.5,.5)
 stamp('Route118',30,2.5,759,219,1,.5)
 stamp('Route109',27,35,758,219.5,2,.5)
 stamp('Route109',26.5,28,466,300,1.5,.5)
 // One last shelf seals the open east end of the League's cliff.
 // Keep the generated west quarter and its upright shaded wall.
 stamp('Route109',28.5,28,799,178,1,.5)
 stamp('Route109',29,28.5,799.5,178.5,.5,.5)
 stamp('Route109',30,35,799.5,179,.5,.5)
 stamp('Route110',4,59.5,799,179.5,1,.5)
 stamp('Route110',4,61,797,179)
 stamp('Route110',37,21,798,179)
 faraway.paint(stamp)
 paintDayCare(stamp)
 // Continue the water-backed tree crowns of Route 123 around the cape.
 for(let x=460;x<=463;x++){
  stamp('Route123',139,6,x,146)
  stamp('Route103',51,6,x,147)
  stamp('Route103',51,6,x,148)
 }
 forestBank(stamp,162,165)
 // Route 107 meets the surf half a tile out of phase.
 stamp('Route109',33,31,88,380,1,1.5)
 stamp('Route109',30,35,88,381.5,.5,.5)
 stamp('Route109',2.5,.5,88.5,381.5,.5,.5)
 // Cap Lilycove's northern inlet with grass on the left and sand on the right.
 stamp('Route119',0,35,516,69,2,1)
 stamp('Route118',30,3,518,69)
 // Close the west tip of the beach above Route 123.
 stamp('Route109',30,35,415.5,139.5,.5,.5)
 // The beach meets solid rock to the south. Surf faces west only.
 stamp('Route109',24.5,32,158,211,1.5,.5)
 // Round off the end of Route 131 where the cape turns toward the cave.
 for(let x=514;x<522;x++){
  stamp('Route131',0,10,x,258)
  if(x>514)stamp('Route131',x===521?54:52,11,x,259)
 }
 // End the sand on surf above the wet bank. Its thin rear edge
 // continues until it meets Route 131's first cliff cap.
 stamp('Route109',30,35,513.5,257.5,.5,.5)
 stamp('Route119',17,30,513,258)
 stamp('Route119',16,21,513,259)
 stamp('Route119',0,35,514,259)
 stamp('Route119',7,16,514,259,1,.125)
 // Extend Fortree's canopy with the city's tall and partially hidden
 // palms. Both forms include the small trees in front of the trunk.
 for(const [x,y] of [[325,-7],[355,25]])stamp('FortreeCity',12,6,x,y,3,4)
 for(const [x,y] of [[343,-10],[334,21]])stamp('FortreeCity',14,16,x,y,3,3)
 // The short northern palm needs foliage behind its left frond.
 stamp('Route103',51,6,343,-11)
 // Route 115's last column contains the left halves of nine trees.
 // Complete them from the preceding pair, then step the forest back
 // onto the even grid above Rustboro.
 stamp('Route115',38,51,40,91,1,17)
 stamp('Route101',7,1,40,108)
 for(let y=105;y<=109;y++)stamp('Route101',11,0,41,y)
 stamp('Route101',11,0,40,109)
 for(const x of [524,525])stamp('Route101',11,0,x,9)
 // Source tree rows that reach into the generated tile above them.
 const tips=[
  [404,-20,2],[523,10,1],[524,58,1],[482,70,1],[514,70,1],
  [406,80,10],[427,80,4],[440,80,1],[446,80,17],
  [39,91,1],[40,110,1],[40,120,20],[120,220,13],[70,240,25]
 ]
 // A flower's animated 8px patch would overwrite the 4px leaves.
 const underTip=(x,y)=>tips.some(([l,t,n])=>y===t-1&&x>=l&&x<l+2*n)
 // Reserve the entire footprint of hand-placed features, including partial tiles.
 const protectedCells=new Set()
 for(const [, , ,x,y,w=1,h=1] of stamps)
  for(let j=Math.floor(y);j<y+h;j++)for(let i=Math.floor(x);i<x+w;i++)protectedCells.add(index(i,j))
 function groundType(x,y){
  if(!ridge(x,y)||protectedCells.has(index(x,y))||shaded(x,y)||gate(x,y)||underTip(x,y)||
    coniferEdges.has(index(x,y))||excluded.some(a=>x*16<a.x+a.w&&(x+1)*16>a.x&&y*16<a.y+a.h&&(y+1)*16>a.y)||
    x>=120&&x<161&&y>=20&&y<50||x>=40&&x<80&&y>=360&&y<386||
    x>=146&&x<=157&&y>=212&&y<220||x>=80&&x<94&&y>=22&&y<34)return 0
  if(!at(x,y))return openSea(x,y)?2:0
  if(at(x,y)<=3||altitude(x,y))return 0
  if(plateau(x,y,0)){
   let plain=false
   paintFallarbor((name,u,v)=>{plain=name==='Route113'&&((u===21&&v===5)||(u===43&&v===2))||name==='Route114'&&u===22&&v===0},x,y)
   return plain?3:0
  }
  return ash(x,y)?0:1
 }
 // Plan before drawing, so every chunk sees the same tree edges and rock clearances.
 const openings=new Set(),noRocks=new Set(),edits=[],dirty=new Map()
 const chunk=80
 function mark(x,y,margin){
  for(let u=(x-margin)&~3;u<=x+margin;u+=4)for(let v=(y-margin)&~3;v<=y+margin;v+=4){
   if(u<0||u>=width||v<north||v>=height)continue
   const k=Math.floor(u/chunk)+','+Math.floor(v/chunk)
   if(!dirty.has(k))dirty.set(k,new Set())
   dirty.get(k).add((v-north)/4*(width/4)+u/4)
  }
 }
 function plan(build,kind){
  const clear=(x,y,w=1,h=1)=>{
   for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)if(groundType(i,j)!==kind)return false
   return true
  }
  function keepOpen(x,y,pad){
   for(let j=y-pad;j<=y+pad;j++)for(let i=x-pad;i<=x+pad;i++)noRocks.add(index(i,j))
  }
  function place(x,y,w,h,paint){
   for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
    const type=groundType(i,j)
    if(type!==kind&&!(kind===1&&type===3))throw Error('Protected terrain at '+[i,j,build.name])
    if(kind===1){openings.add(index(i,j));mark(i,j,1)}
    else {keepOpen(i,j,1);mark(i,j,0)}
   }
   edits.push({x,y,w,h,paint})
  }
  const views=build({areas,clear,berry:pilots.berry,ashFloor:(x,y)=>groundType(x,y)===3,
   tile(file,u,v,x,y,w=1,h=1){
    place(x,y,w,h,({tile})=>tile(file,u,v,x,y,w,h))
   },
   beach(x,y,at){place(x,y,1,1,({beach})=>beach(x,y,at))},
   guest(title,x,y,radius=1){
    if(kind===2)keepOpen(x,y,radius+1)
    pilots.guest(title,x,y,radius,kind===2?'ocean':'land')
   }})
  pilots.views.push(...views)
 }
 pilots.views=[]
 plan(west,1)
 plan(east,1)
 plan(oceans,2)
 const dice=(x,y)=>{const a=Math.sin(x*71.37+y*123.77)*42417;return a-Math.floor(a)}
 // A rock occupies two tiles in each direction and checks a one-tile buffer.
 // Save the whole rock even when only its buffer intersects a swimming path.
 for(const p of noRocks){
  const x=p%width,y=Math.floor(p/width)+north
  for(let i=(x-1)&~1;i<=x+1;i+=2)for(let j=(y-1)&~1;j<=y+1;j+=2){
   if(dice(i,j)<.035&&wave(i,j)>1.25&&offshore(i,j,openSea))mark(i,j,1)
  }
 }
 const terrain=[southwest(areas)]
 pilots.layers=new Map()
 pilots.ground=(o,x,y)=>{
  if(o.region==='southwest')return pilots.layer
  if(o.region==='woods')return pilots.woods
  const base=terrain.find(a=>a!==terrain[0]&&x>=a.x&&x<a.x+a.w&&y>=a.y&&y<a.y+a.h)
  return pilots.layers.get(base)??base
 }
 pilots.savedPixels=0
 for(let top=north;top<height;top=top<0?0:top+chunk)for(let left=0;left<width;left+=chunk){
  const right=left+chunk,bottom=top<0?0:Math.min(top+chunk,height)
  const regions=[]
  for(let y=top;y<bottom;y++){
   let x=left
   while(x<right){
    if(!vacant(x,y)){x++;continue}
    const start=x
    while(x<right&&vacant(x,y))x++
    regions.push([start,y,x-start,1])
   }
  }
  if(!regions.length)continue
  const contains=(x,y)=>x>=left&&x<right&&y>=top&&y<bottom&&vacant(Math.floor(x),Math.floor(y))
  const local=edits.filter(({x,y,w,h})=>x<right&&x+w>left&&y<bottom&&y+h>top)
  function paint({tile,water,grass,rock,beach,ledge,ashBank,g,atlas},enriched=false){
   const cleared=(x,y)=>enriched&&openings.has(index(x,y))
   const crown=(x,y)=>!cleared(x,y)&&canopy(x,y)
   const pine=(x,y)=>!cleared(x,y)&&conifer(x,y)
   const sea=(x,y)=>(!enriched||!noRocks.has(index(x,y)))&&openSea(x,y)
   const cliff=[['Route110',35,18],['Route110',36,18],['Route110',38,18],
    ['Route110',35,19],['Route103',39,0],['Route103',49,5],
    ['Route110',33,24],['Route103',58,4],['Route103',49,6]]

   for(const [l,y,w] of regions)for(let x=l;x<l+w;x++){
    if(cleared(x,y))continue
    if(pass.contains(x,y)){
     g.drawImage(pass.img,x*16-pass.x,y*16-pass.y,16,16,x*16,y*16,16,16)
     continue
    }
    if(x>=121&&x<160&&y>=20&&y<=26){
     if(y===20)paintNorthRidge(peak,g,tile,ashBank,x)
     continue
    }
    if(crater(x,y)){paintCrater(peak,g,tile,ashBank,x,y);continue}
    if(summit(x,y)){paintSummit(peak,g,tile,x,y);continue}
    const h=at(x,y),z=altitude(x,y)
    if(eastSeam(x,y)){paintEast(tile,x,y,g,atlas);continue}
    if(centralSeam(x,y)){paintCentral(tile,x,y);continue}
    if(gate(x,y)){
     if(y<=63||y>=77){
      const u=x-(y<=63?485:435)
      if(y===77)tile('SafariZone',u===4?85:70+u,69,x,y)
      else if(y>=62&&y<=63)tile('Route121',35+u,y-58,x,y)
      else tile('Route121',35+u,y===61?3:1,x,y)
     }else if(!gate(x,y-1)||!gate(x,y+1))tile('Route121',32,4,x,y)
     else if(!gate(x-1,y)||!gate(x+1,y))grass(x,y)
     else tile('SafariZone',57,74,x,y)
     continue
    }
    // Continue the sand-rooted palms on Route 106 and Dewford.
    if(x>=60&&x<80&&y>=380&&y<386&&h>1){
     const base=380+Math.max(0,Math.round(1.1*Math.sin(x*.98)+.5*wave(x,y)))
     if(y<=base){tile('Route106',78,y===base?14:13,x,y);continue}
    }
    if(x>=40&&x<60&&y>=360&&y<380&&h>1){
     const donor=dewfordTiles[dewfordPalms[y-360][x-40]]
     if(donor){tile('DewfordTown',...donor,x,y);continue}
    }
    if(shop(x,y)){
     // Repeat the Contest Hall's silver panels between its beveled edges.
     // Below the eaves, leave half a tile of store wall above the windows.
     const u=x===503?20:x===511?26:21
     if(y<69)tile('LilycoveCity',u,18.5+(y-66),x,y)
     else{
      tile('LilycoveCity',u,22.5,x,y,1,.5)
      tile('LilycoveCity',x-480,1,x,y+.5,1,.5)
     }
     continue
    }
    if(hideout(x,y)){
     const cell=reefTiles[reefRows[y-65][x-544]]
     if(cell)tile('Route128',...cell,x,y)
     else water(x,y)
     continue
    }
    if(h>2&&plateau(x,y,z)){paintFallarbor(tile,x,y);continue}
    if(shoal(x,y)){
     // Close the cropped rock faces off Sky Pillar's southern shore.
     if(x<533)tile('FarawayIsland_Entrance',x===526?0:x===532?33:2,x===532?19:38,x,y)
     else tile('Route131',x-536+(x>=539?51:50),13,x,y)
     continue
    }
    if(outcrop(x,y)){
     const name='FarawayIsland_Entrance'
     // Faraway's cropped islet needs a full east wall followed by
     // a submerged edge, just as on its west side.
     const u=x-fx,v=y-fy
     if(v===41)tile(name,u===38?33:30,20,x,y)
     else if(u===38){
      if(v===31)water(x,y)
      else tile(name,33,19,x,y)
     }else if(u===37){
      if(v===31)tile('Route125',56,1,x,y)
      else if(v===40)tile('Route103',47,0,x,y)
      else tile('Route103',79,0,x,y)
     }else tile(name,33,v,x,y)
     continue
    }
    if(terrainTile(x,y))continue
    if(x===146&&y>=212&&y<220){tile('Route103',26,19,x,y);continue}
    if(x===157&&y>=212&&y<220){tile('Route103',43,19,x,y);continue}
    if(!h){water(x,y);continue}
    if(h<=2){beach(x,y,at);ledge(x,y,at,true);continue}
    if(z){
     const u=altitude(x-1,y)<z?0:altitude(x+1,y)<z?2:1
     const v=altitude(x,y-1)<z?0:altitude(x,y+1)<z?2:1
     const j=v*3+u
     // A tall ridge can end directly on turf. Choose the backing
     // from the exposed neighbors, including on the higher tiers.
     const interior=at(x-1,y)>2&&at(x+1,y)>2&&at(x,y-1)>2&&at(x,y+1)>2&&
      (u===1||altitude(x+u-1,y)>0)&&(v===1||altitude(x,y+v-1)>0)
     // Follow the lower shelf around Mt. Chimney's west face.
     const westShelf=z===1&&x>=80&&x<94&&y>=26&&y<=47
     // The low outcrop over Route 115 belongs to the Meteor Falls ridge.
     const isOlive=meteor(x,y)||westShelf||x===89&&y===57||x===91&&y===67||(x>=41&&x<52&&y>=102&&y<=105)
     // A corner can have all four sides at the same elevation.
     // The missing diagonal joins the two faces on either side.
     if(j===4){
      const bend=altitude(x-1,y-1)<z?0:altitude(x+1,y-1)<z?1:
       altitude(x-1,y+1)<z?2:altitude(x+1,y+1)<z?3:-1
      if(bend>=0){tile(...(isOlive?oliveBends:cliffBends)[bend],x,y);continue}
     }
     if(isOlive){
      if(interior)tile('Route114',...oliveInside[j],x,y)
      else if(westShelf&&y<=34)ashBank(...olive[j],x,y,true,16)
      else tile(...olive[j],x,y)
     }else if(!interior&&ashCoast(x,y)){
      tile('Route113',...ashCliffs[j],x,y)
     }else tile(...(interior?cliffInside:cliff)[j],x,y)
     continue
    }
    const trees=coniferEdges.has(index(x,y))||grove(x,y)
    if(x>=80&&x<94&&y>=22&&y<34){
     // Stagger the last pairs of tree roots above the ash grass.
     const foot=[25,25,25,26,27,28,28,27,26,25,25,25,24,23][x-80]
     if(y<foot)tile('Route113',18-(x&1),y&1,x,y)
     else if(y===foot)tile('Route113',19+((x+y)&1),1,x,y)
     else if(y===30&&x===85||x===90&&y===27)tile('Route113',57,2,x,y)
     else if(y===32&&x===86)tile('Route113',87,0,x,y)
     else if(y===29&&x===90||y===30&&x>=89||y===31&&x>=87&&x<=90||y===32&&x>=88)
      tile('Route113',43,2,x,y)
     else tile('Route113',21,5,x,y)
    }else if(ash(x,y)){
     // The forest also ends where the mountain steps into the ash field.
     if(!ash(x,y+1)||crater(x,y+1))
      tile('Route113',19+((x+y)&1),1,x,y)
     else tile('Route113',2+x%2,16+(y%2),x,y)
    }else if(trees&&!big(x,y)){
     const above=pine(x,y-1),below=pine(x,y+1)
     if(!above&&!below){grass(x,y);continue}
     const [u,v]=!above?[51,5]:below?[51,6]:[63,5]
     tile('Route103',u,v,x,y)
    }else if(!trees&&dice(x,y)<.066&&!(y%2&&crown(x&~1,y+1))&&!underTip(x,y))tile('LittlerootTown',0,8,x,y)
    else if(!trees&&wave(x*.77,y*.66)>1.05)tile('Route101',2,2,x,y)
    else grass(x,y)
   }
   if(enriched)for(const edit of local)edit.paint({tile,beach})
   for(let y=top;y<=bottom;y+=2)for(let x=left;x<right;x+=2){
    if(y===bottom){
     if(vacant(x,y)&&crown(x,y))treeTips(g,atlas.LittlerootTown,x,y,1)
     continue
    }
    if(!contains(x,y))continue
    if(!at(x,y)){
     if(dice(x,y)<.035&&wave(x,y)>1.25&&offshore(x,y,sea))rock(x,y,dice(y,x)>.4)
     continue
    }
    if(!crown(x,y)||terrainTile(x,y))continue
    // Paint only the leaves over the preceding trunk, rock or grass.
    treeTips(g,atlas.LittlerootTown,x,y,1)
    g.drawImage(atlas.Route101,32,176,32,32,x*16,y*16,32,32)
   }
   for(const [file,u,v,x,y,w=1,h=1,animate] of stamps){
    if(x<right&&x+w>left&&y<bottom&&y+h>top)tile(file,u,v,x,y,w,h,animate)
   }
   if(left<40&&right>20&&top<=12&&bottom>-10)paintWestRidge(tile,ledge)
   for(const [x,y,n] of tips)if(y>top&&y<=bottom&&x<right&&x+2*n>left)
    treeTips(g,atlas.LittlerootTown,x,y,n)
  }
  const build=enriched=>renderTerrain(donors,regions,left,top,right-left,bottom-top,
   {contains,paint:brush=>paint(brush,enriched)})
  const base=build(false)
  terrain.push(base)
  const blocks=dirty.get(left/chunk+','+Math.floor(top/chunk))
  if(blocks){
   const rich=build(true)
   pilots.savedPixels+=shareHabitatCanvas(base,rich,blocks,width/4,north/4)
   pilots.layers.set(base,rich)
  }
 }
 // Only extend the atlas where a cropped coast meets the open ocean.
 function rim(x,y,w,h,paint){
  terrain.push(renderTerrain(areas,[[x,y,w,h]],x,y,w,h,{paint,contains:(u,v)=>u>=x&&v>=y&&u<x+w&&v<y+h}))
 }
 rim(-2,36,2,5,paintNorthwestRim)
 rim(-12,140,12,100,paintWestRim)
 rim(800,160,12,100,paintEastRim)
 return terrain
}
