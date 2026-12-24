// Two openings in the existing broadleaf forest. All clearing boundaries
// follow the 2×2 canopy grid, leaving the original routes and shore intact.
// Rows are pairs of [west,east) spans, north to south, two metatiles high.
export function inland({vacant,tile,guest}){
 const floor=new Set()
 const key=(x,y)=>y*256+x
 function glade(top,rows){
  rows.forEach((spans,i)=>{
   const y=top+2*i
   for(let j=0;j<spans.length;j+=2){
    for(let x=spans[j];x<spans[j+1];x+=2){
     for(const u of [x,x+1])for(const v of [y,y+1]){
      if(!vacant(u,v))throw Error('Glade intersects a landmark at '+[u,v])
      floor.add(key(u,v))
      tile('LittlerootTown',10,0,u,v)
     }
    }
   }
  })
 }
 function stamp(file,u,v,x,y,w=1,h=1){
  for(let i=0;i<w;i++)for(let j=0;j<h;j++)
   if(!floor.has(key(x+i,y+j)))throw Error('Stamp outside glade at '+[x+i,y+j])
  tile(file,u,v,x,y,w,h)
 }
 function flowers(points){
  for(const [x,y] of points){
   // The top four pixels of a crown overlap the grass immediately above it.
   if(!floor.has(key(x,y+1)))throw Error('Flower underneath a crown at '+[x,y])
   stamp('LittlerootTown',0,8,x,y)
  }
 }
 function grass(top,rows){
  rows.forEach(([x,n],i)=>{
   for(let j=0;j<n;j++)stamp('Route101',2,2,x+j,top+i)
  })
 }
 function ledge(x,y,w){
  stamp('Route101',2,7,x,y)
  for(let j=1;j<w-1;j++)stamp('Route101',7,6,x+j,y)
  stamp('Route101',10,6,x+w-1,y)
 }
 // A succession of small meadows follows the contours of the headland
 // below Route 102. Keep a wooded knuckle between the two grassy arms.
 glade(262,[
  [76,82,92,96,100,108,112,114],
  [72,86,90,116],
  [74,80,82,92,94,114],
  [86,90,96,116],
  [98,110,112,116],
  [102,108,110,114],
  [104,116],
  [106,118],
  [104,108,110,118],
  [104,116],
  [100,114],
  [98,106,108,112],
  [94,104],
  [90,100],
  [88,100],
  [90,96]
 ])
 // Petalburg's pond tiles include the small inward turns between
 // successive ledges, and a one-pixel bank in the grass below the pool.
 const water={L:[22,2],'-':[23,2],R:[25,2],l:[19,4],r:[25,3],
  '~':[23,3],p:[22,3],q:[6,23],'_':[19,9]}
 const pond=[
  '   L-----R ',
  'L--p~~~~~r ',
  'l~~~~~~~~qR',
  'l~~~~~~~~~r',
  'l~~~~~~~~~r',
  'l~~~~~~~~~r',
  '___________'
 ]
 pond.forEach((row,i)=>[...row].forEach((ch,j)=>{
  if(ch!==' ')stamp('PetalburgCity',...water[ch],99+j,264+i)
 }))
 grass(263,[[76,3],[74,5],[74,4],[75,2]])
 grass(264,[[90,3],[90,4],[89,3]])
 grass(266,[[112,2],[111,3],[112,3],[113,2]])
 flowers([[80,263],[79,264],[81,264],[85,266],[87,267],[94,263],[96,264],
  [97,265],[98,265],[101,263],[104,263],[105,263],[110,267],[98,268],
  [98,270],[102,271],[103,271],[111,268],[113,271],[112,272]])
 // Preserve the irregular light turf patch and its full rounded edge.
 function lightGrass(x,y){
  stamp('Route101',7,9,x+2,y,3)
  stamp('Route101',5,10,x,y+1,5,3)
 }
 lightGrass(108,274)
 ledge(110,279,6)
 grass(275,[[114,2],[114,3],[113,4],[115,2]])
 grass(282,[[101,3],[100,4],[99,4],[100,2]])
 grass(287,[[94,3],[92,5],[92,4],[91,3]])
 flowers([[104,274],[106,275],[107,277],[106,279],[115,280],[111,281],
  [109,282],[104,284],[103,285],[98,287],[98,290],[95,291],[94,292]])
 guest('Shroomish',83,265)
 guest('Lotad',101,267)
 guest('Marill',106,267)
 guest('Zigzagoon',110,275)
 guest('Seedot',106,281)
 guest('Wurmple',96,289)

 // The woodland behind Birch's lab opens into a second, drier meadow.
 // Retain a continuous strip of canopy behind the original map's edge.
 glade(302,[
  [122,126,132,138],
  [120,128,130,140,142,146],
  [118,136,138,146],
  [120,134,136,144],
  [122,128,130,140],
  [124,128,132,136]
 ])
 grass(303,[[122,2],[121,4],[121,3],[119,4],[120,2]])
 grass(305,[[143,2],[141,4],[140,4],[141,2]])
 grass(310,[[130,3],[131,4],[133,3]])
 lightGrass(126,306)
 ledge(132,305,5)
 flowers([[124,303],[125,304],[127,305],[123,307],[122,308],[121,308],
  [124,310],[125,311],[126,311],[132,303],[134,303],[135,303],[138,305],
  [138,307],[139,308],[137,309],[137,310],[135,311]])
 guest('Poochyena',124,308)
 guest('Poochyena',128,307)
 guest('Taillow',132,307)
 return {x:105,y:274,w:42,h:32}
}
