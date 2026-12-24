// Emerald metatile coordinates for the western valleys. Openings follow
// complete 2×2 canopy cells. Keep wild walks on an interior 3×3 patch.
export function west({clear,ashFloor,tile,guest,berry}){
 const views=[]
 function view(x,y,w,h,label,route){views.push({x,y,w,h,label,route})}
 const ground=new Set()
 const key=(x,y)=>y*256+x
 function glade(y,rows){
  for(const [left,right] of rows){
   for(let x=left;x<right;x+=2){
    if(!clear(x,y,2,2))continue
    for(let i=0;i<2;i++)for(let j=0;j<2;j++){
     ground.add(key(x+i,y+j))
     tile('LittlerootTown',10,0,x+i,y+j)
    }
   }
   y+=2
  }
 }
 function paint(file,u,v,x,y,w=1,h=1){
  for(let i=0;i<w;i++)for(let j=0;j<h;j++){
   if(!ground.has(key(x+i,y+j)))throw Error('Western habitat outside glade '+[x+i,y+j])
  }
  tile(file,u,v,x,y,w,h)
 }
 function grass(y,rows){
  for(const [x,n] of rows){
   for(let i=x;i<x+n;i++)paint('Route101',2,2,i,y)
   y++
  }
 }
 function bloom(points,file='LittlerootTown'){
  for(const [x,y] of points){
   // The next tree's leaf tips can extend four pixels into this tile.
   if(!ground.has(key(x,y+1)))continue
   if(file==='Route117')paint(file,21,4,x,y)
   else paint(file,0,8,x,y)
  }
 }
 function ledge(x,y,w){
  paint('Route101',2,7,x,y)
  for(let i=1;i<w-1;i++)paint('Route101',7,6,x+i,y)
  paint('Route101',10,6,x+w-1,y)
 }
 function outcrops(pairs){
  for(const [x,y,n=1] of pairs){
   if(n===2)paint('Route112',25,8,x,y,2,2)
   else paint('Route112',32,7,x,y)
  }
 }
 function lake(x,y,rows){
  // Raised banks and inward steps from Petalburg's two ponds.
  const source={L:[22,2],'-':[23,2],R:[25,2],l:[19,4],r:[25,3],
   '~':[23,3],p:[22,3],q:[6,23],'_':[19,9]}
  rows.forEach((s,j)=>[...s].forEach((ch,i)=>{
   if(ch!==' ')paint('PetalburgCity',...source[ch],x+i,y+j)
  }))
 }

 // The shelf north of the glass workshop is only a few tiles wide.
 // Retain every original ash crown and the high escarpment behind it.
 for(const [x,y] of [[144,-12],[145,-11],[146,-11],[148,-11],[149,-11],
  [150,-10],[153,-10],[154,-10],[157,-12],[158,-12],[159,-12],
  [171,-4],[172,-4],[175,-3],[176,-3]]){
  if(ashFloor(x,y))tile('Route113',43,2,x,y)
 }
 for(const [name,x,y] of [['Spinda',146,-12],['Skarmory',156,-11],['Slugma',174,-3]]){
  let safe=true
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(!ashFloor(x+i,y+j))safe=false
  if(safe)guest(name,x,y)
 }
 view(153,-8,42,24,'Ash near Fallarbor','Route113')

 // Sheltered coastal ledge above Route 115.
 glade(28,[[16,20],[14,24],[12,20],[10,18],[8,14]])
 grass(31,[[15,3],[14,4],[13,3],[13,2]])
 bloom([[12,35],[16,34],[18,31],[20,30],[11,36]])
 guest('Jigglypuff',15,32)

 // The foothills beneath the cable car retain two volcanic outcrops.
 // Broad swathes of scrub follow the jogs in the ledges.
 glade(54,[[106,112],[106,114],[104,114],[106,116],[108,122],[110,126],
  [108,130],[106,122],[102,116],[100,116],[102,116],[106,114]])
 glade(70,[[126,136],[122,138],[118,134],[112,130],[108,126],[108,120],
  [110,122],[114,126],[118,132],[120,132],[120,130]])
 grass(56,[[108,3],[107,5],[108,5],[110,3]])
 grass(70,[[110,4],[108,5],[106,6],[105,4],[104,3]])
 grass(77,[[120,4],[118,6],[118,4],[117,3]])
 grass(86,[[120,3],[119,5],[121,5],[122,4]])
 ledge(111,65,8)
 ledge(122,75,7)
 ledge(111,83,6)
 outcrops([[105,58],[107,60,2],[109,61],[111,62],[112,61,2],
  [116,64],[122,65],[119,67,2],[117,68],[115,69],[113,70],
  [104,75],[106,76,2],[109,77],[128,71,2],[130,72],[132,74,2],
  [125,78],[123,78,2],[116,81],[110,80],[112,81,2],[118,85],
  [126,88,2],[128,89],[124,90]])
 guest('Numel',108,72)
 guest('Numel',113,74)
 guest('Spoink',115,67)
 guest('Machop',126,73)
 guest('Torkoal',122,88)
 view(118,74,46,38,'Lavaridge foothills','Route112')

 // Route 116's grassy shelf beneath the Meteor Falls ridgeline.
 glade(104,[[56,64],[52,68],[48,76],[46,80],[46,78],[50,72],[54,60]])
 grass(107,[[55,3],[53,6],[54,5],[54,2]])
 grass(111,[[68,4],[67,7],[66,6],[67,2]])
 ledge(56,111,8)
 ledge(47,113,6)
 bloom([[49,109],[51,110],[55,114],[58,115],[65,109],[66,108],[72,110],[75,111]])
 guest('Nincada',55,109)
 guest('Whismur',62,108)
 guest('Skitty',70,112)

 // A small enclosed garden above the Day Care fields. The six planting
 // beds and complete fence come from the Berry Master's garden.
 glade(104,[[156,170],[156,176],[154,180],[150,182],[152,184],[150,178],
  [154,176],[158,178],[160,168],[158,166],[156,164],[158,166],[160,168],
  [162,168],[160,166]])
 paint('Route123',10,2,158,105,10,6)
 for(const [i,x] of [159,160,162,163,165,166].entries()){
  berry(x,106,14+i%3)
  berry(x,108,2+i)
 }
 for(let x=169;x<175;x+=2)paint('Route117',38,1,x,108,1,2)
 for(let x=155;x<163;x+=2)paint('Route117',38,1,x,114,1,2)
 // A worn path from the opening down to the trees.
 paint('Route117',35,7,162,110)
 paint('Route117',49,7,163,110)
 for(const y of [111,112,113]){
  paint('Route117',33,13,162,y)
  paint('Route117',35,11,163,y)
 }
 paint('Route117',30,11,162,114)
 paint('Route117',37,9,163,114)
 grass(109,[[176,2],[175,4],[175,5],[177,2]])
 grass(115,[[169,3],[168,5],[169,4],[169,3]])
 grass(125,[[160,2],[160,3],[161,3],[162,3]])
 bloom([[159,111],[160,111],[166,111],[167,111],[174,110],[158,116],
  [162,117],[164,118],[164,117],[160,121],[159,122],[163,124],[165,129]],'Route117')
 guest('Taillow',155,109)
 guest('Electrike',176,111)
 guest('Linoone',171,116)
 guest('Zigzagoon',161,126)
 view(166,116,40,34,'Fields above Route 117','Route117')

 // Sunlit pond between the city wall and Petalburg's shaded canopy.
 glade(142,[[56,66],[50,68],[48,70],[46,68],[48,70],[52,76],
  [56,78],[62,84],[66,82],[68,80],[72,78]])
 lake(53,145,['    L----R',' L--p~~~~r','Lp~~~~~~~q--R','l~~~~~~~~~~~r',
  'l~~~~~~~~~~~r','l~~~~~~~~~~~r','l~~~~~~~~~~~r','_____________'])
 grass(145,[[50,2],[49,3],[48,3],[48,2]])
 grass(155,[[68,5],[67,7],[68,4],[68,3]])
 bloom([[52,145],[55,145],[58,144],[62,144],[64,145],[65,146],[66,149],
  [66,152],[54,153],[56,154],[57,153],[64,154],[70,159],[72,160],[76,159]])
 guest('Marill',56,149)
 guest('Corphish',62,149)
 guest('Skitty',70,156)
 guest('Nincada',76,161)
 view(62,151,42,30,'Pond east of Rustboro','RustboroCity')

 // A strip of pale turf and broken ledges above the forest paths.
 glade(144,[[96,102],[92,110],[88,114],[86,110],[88,106],[92,104],
  [96,108],[98,114],[102,116],[104,114],[106,112]])
 grass(148,[[103,4],[102,7],[104,4],[104,2]])
 grass(157,[[101,4],[100,6],[101,3],[103,2]])
 paint('Route101',7,9,94,149,3)
 paint('Route101',5,10,92,150,5,3)
 ledge(95,154,7)
 bloom([[89,151],[91,150],[97,146],[98,147],[99,146],[105,153],[104,153],
  [101,156],[107,160],[110,160],[111,161]])
 guest('Abra',95,151)
 guest('Taillow',105,149)
 guest('Swablu',108,161)

 // Flower gardens echo the picket rows across Route 117. The banks
 // recede into open meadow here instead of enclosing another building.
 glade(164,[[148,156],[138,162],[134,166],[130,164],[128,162],[130,162],
  [134,162],[144,164],[150,170],[156,166]])
 paint('Route117',7,3,139,168,8,4)
 paint('Route117',8,14,148,174,9,4)
 // The second bed opens toward the grass path on its north side.
 for(let x=149;x<156;x++)paint('Route117',21,4,x,173)
 grass(170,[[133,3],[132,5],[132,4],[134,2]])
 grass(168,[[158,4],[157,7],[158,4],[159,3]])
 bloom([[137,168],[138,169],[140,172],[143,173],[144,174],[141,174],[136,175],
  [137,175],[147,168],[148,169],[150,168],[151,169],[152,168],[155,167],
  [154,168],[157,172],[157,174],[158,175],[160,177],[155,179],[156,179],
  [163,181],[162,181]],'Route117')
 guest('Illumise',141,174)
 guest('Volbeat',152,170)
 guest('Oddish',160,170)
 guest('Plusle',132,172)
 guest('Minun',136,173)
 view(147,171,44,28,'Verdanturf meadows','VerdanturfTown')

 // Low wetlands backed by the Cycle Road headland.
 glade(178,[[172,180],[168,180],[166,180],[166,178],[168,182],[170,182],
  [170,182],[172,184],[172,182],[172,184],[172,184],[170,184],
  [170,186],[168,184],[166,178]])
 lake(172,187,['  L-----R','L-p~~~~~r','l~~~~~~~r','l~~~~~~~r',
  'l~~~~~~~r','l~~~~~~~r','_________'])
 grass(181,[[172,5],[171,7],[170,6],[169,4]])
 grass(198,[[176,3],[175,5],[173,8],[173,5],[172,4]])
 bloom([[178,184],[177,185],[172,186],[174,186],[181,189],[181,188],
  [174,194],[176,194],[177,195],[175,196],[180,198],[182,198],[171,202]])
 guest('Electrike',173,183)
 guest('Goldeen',176,190)
 guest('Gulpin',175,200)
 view(176,191,36,32,'Cycling Road wetlands','Route110')

 // Forest openings between the woods and Route 103.
 glade(178,[[112,122],[106,124],[104,122],[106,120],[108,122],[110,120],
  [108,116],[106,114],[106,112],[104,112],[106,114],[108,114]])
 grass(181,[[112,3],[110,7],[111,6],[113,3]])
 grass(192,[[109,3],[108,3],[107,4],[107,3]])
 ledge(112,187,6)
 bloom([[108,183],[109,182],[117,185],[118,185],[117,186],[113,189],
  [112,191],[108,197],[110,198]])
 guest('Shroomish',113,183)
 guest('Seedot',109,194)
 glade(206,[[106,116],[108,124],[112,130],[114,134],[110,126],[108,122],
  [108,116],[104,114],[100,112],[98,108]])
 grass(210,[[122,4],[121,6],[122,5],[123,5]])
 grass(218,[[110,4],[110,4],[109,3]])
 ledge(112,209,6)
 bloom([[113,211],[114,212],[110,216],[112,216],[118,213],[119,213],[120,214]])
 guest('Ralts',124,212)
 guest('Lombre',111,219)
 glade(228,[[84,96],[80,100],[76,98],[78,92],[84,90]])
 grass(229,[[87,4],[86,7],[88,6],[90,4]])
 bloom([[83,230],[81,232],[87,234],[87,233],[92,232],[94,232]])
 guest('Wurmple',85,232)
 view(110,208,38,38,'East of Petalburg Woods','Route102')
 return views
}
