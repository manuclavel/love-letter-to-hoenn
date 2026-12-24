// The outer sea uses native shelf, current and rock tiles. Place whole
// features, including their walk buffers, or leave the channel open.
export function oceans({clear,tile,guest,beach}){
 const views=[]
 function view(x,y,w,h,label,route){
  views.push({x,y,w,h,label,route:'Route'+route})
 }
 // Source rectangles include their own seams back to ordinary sea.
 // The longer shelves have staggered ends, so copy only the indicated
 // strips to leave the adjacent boulders and other route scenery behind.
 const shapes={
  foam:[105,7,0,2,2],rock:[105,7,2,2,2],stack:[107,20,3,3,3],
  spur:[131,36,20,4,3],chain:[129,8,17,9,6,[[0,6,3],[0,9,3]]],
  islet:[125,41,13,10,8],skerry:[125,44,25,6,6],
  spit:[125,20,27,9,9],sand:[109,6,40,5,5],
  pool:[124,29,30,4,4],shoal:[128,54,18,10,6],
  shelf:[125,57,17,6,10,[[0,4,2],[0,5,3],[0,6,5]]],
  ridge:[128,100,18,18,7,[[0,18,2],[1,17,3],[9,9,1],[9,7,1]]],
  rift:[128,67,17,15,7,[[0,5,1],[0,15,6]]]
 }
 function place(name,x,y){
  const [route,u,v,w,h,rows]=shapes[name]
  if(!clear(x-1,y-1,w+2,h+2))return
  let offset=0
  for(const [left,width,height] of rows??[[0,w,h]]){
   tile('Route'+route,u+left,v+offset,x+left,y+offset,width,height)
   offset+=height
  }
 }
 function trail(points){
  for(const [x,y,name='foam'] of points)place(name,x,y)
 }
 function visitors(points){
  for(const [title,x,y] of points)if(clear(x-2,y-2,5,5))guest(title,x,y)
 }
 // Short westward eddies reuse the same 0x263 current as Route 134.
 // Each stripe ends at ordinary waves, just like the native channel.
 function current(x,y,rows){
  const width=Math.max(...rows.map(([,r])=>r))
  if(!clear(x-1,y-1,width+2,rows.length+2))return
  for(const [j,[l,r]] of rows.entries())for(let i=l;i<r;i++)
   tile('Route134',17,19,x+i,y+j)
 }
 // A beach is a mask of inclusive spans, each two tiles tall. Hand
 // the corners to the same quadrant assembler as the southwest coast.
 function cay(x,y,rows,decorate){
  const width=1+Math.max(...rows.map(([,r])=>r))
  if(!clear(x-1,y-1,width+2,rows.length*2+2))return
  function land(u,v){
   const row=rows[Math.floor((v-y)/2)]
   return !!row&&u>=x+row[0]&&u<=x+row[1]
  }
  for(const [j,[l,r]] of rows.entries())for(let i=l;i<=r;i++){
   for(let dy=0;dy<2;dy++)beach(x+i,y+j*2+dy,land)
  }
  decorate((route,u,v,dx,dy,w,h)=>tile('Route'+route,u,v,x+dx,y+dy,w,h))
 }

 // The western headland breaks up into steep ochre sea stacks. Leave
 // the entrance to the river on Route 114 wide open between them.
 view(25,-4,52,40,'Western headland',114)
 place('shelf',14,-11)
 place('chain',25,-6)
 place('stack',7,-17)
 trail([[4,-21],[10,-15,'rock'],[12,-8],[10,-3,'rock'],[18,1],[22,3,'rock'],[26,4],[31,1],[35,-8,'rock'],[9,15,'rock'],[7,19]])
 visitors([['Wingull',22,-9],['Pelipper',12,6],['Tentacool',6,10]])
 place('ridge',52,-30)
 place('spur',73,-24)
 place('islet',98,-35)
 trail([[47,-32],[50,-28,'rock'],[63,-21],[70,-26,'rock'],[79,-22],[96,-32,'rock'],[110,-33]])
 visitors([['Wingull',80,-29]])

 // Narrow channels lie parallel to the northern escarpment. A sparse
 // run of submerged rocks leads toward the river mouth above Fortree.
 place('shoal',136,-34)
 place('chain',186,-34)
 place('skerry',214,-27)
 trail([[130,-29],[134,-31],[147,-33,'rock'],[181,-31],[196,-32],[208,-27,'rock'],[223,-25],[232,-29]])
 visitors([['Wailmer',201,-26],['Wailmer',207,-32]])
 place('spit',325,-32)
 place('spur',338,-26)
 place('shoal',365,-32)
 trail([[319,-28],[322,-26,'rock'],[334,-23],[343,-24],[361,-29,'rock'],[376,-31]])
 visitors([['Wingull',338,-32],['Tentacool',354,-26]])

 // Beyond the Safari Zone the rock gives way to sandy palm keys.
 view(557,17,48,44,'East of the Safari Zone',124)
 cay(550,9,[[5,10],[3,12],[0,12],[0,14],[2,14],[4,10]],stamp=>{
  stamp(105,13,48,5,2,1,6)
  stamp(105,14,52,6,4,1,4)
  stamp(105,16,48,4,5,1,4)
  stamp(105,14,50,7,6,1,2)
  stamp(125,43,17,11,7,2,2)
 })
 place('skerry',570,29)
 place('sand',548,34)
 trail([[549,3],[554,5,'rock'],[560,4],[564,6],[567,10,'rock'],[573,22],[575,25,'rock'],[569,36],[552,41]])
 visitors([['Wingull',568,16],['Luvdisc',566,24],['Luvdisc',562,27],['Corsola',555,35]])
 place('islet',556,-22)
 place('pool',584,-12)
 trail([[551,-23],[554,-25],[565,-24,'rock'],[570,-21],[587,-7]])

 // Blue holes and deeper diagonal fault lines frame the northern
 // islands. Preserve open water around the landing beaches.
 view(674,20,60,44,'Northern blue holes',125)
 place('rift',656,9)
 place('pool',670,20)
 place('pool',678,27)
 place('shelf',688,24)
 place('shoal',650,24)
 trail([[649,5],[653,8,'rock'],[663,19],[681,23],[686,21,'rock'],[695,30],[692,36],[684,40]])
 visitors([['Horsea',664,24],['Horsea',668,29],['Sharpedo',679,13],['Pelipper',694,20]])
 place('ridge',641,-24)
 place('skerry',706,-14)
 place('chain',740,25)
 place('rift',765,36)
 trail([[638,-25],[649,-15,'rock'],[662,-18],[702,-13],[715,-11],[736,24],[751,28,'rock'],[756,33],[781,42]])
 visitors([['Wingull',655,-15],['Wailord',724,20],['Wailmer',718,16]])

 // A line of shoals in the lee of Mossdeep, with a deeper outer trench.
 view(751,128,64,46,'Mossdeep shelf',127)
 place('shelf',733,111)
 place('spit',743,121)
 place('rift',758,128)
 place('pool',776,139)
 place('skerry',729,132)
 trail([[726,107],[730,109,'rock'],[735,123],[739,126],[750,131,'rock'],[754,134],[760,141],[766,144],[780,145,'rock'],[783,149]])
 visitors([['Staryu',740,132],['Tentacool',744,138],['Sharpedo',763,121],['Wailmer',771,115]])
 place('chain',777,84)
 place('islet',730,166)
 place('pool',725,193)
 place('rift',770,278)
 trail([[773,84],[787,89,'rock'],[791,93],[726,168],[737,176],[729,187],[765,275],[784,286,'rock'],[788,289]])
 visitors([['Wingull',741,162],['Wailmer',753,272],['Wailmer',747,269]])

 // The sheltered gulf off Slateport has parasols and empty deckchairs,
 // then scattered smaller beaches leading out toward the western currents.
 view(270,247,60,40,'Slateport beaches',109)
 cay(260,240,[[4,10],[2,13],[0,17],[0,15],[3,12],[5,10]],stamp=>{
  stamp(109,27,29,6,2,2,3)
  stamp(109,29,31,9,4,1,3)
  stamp(109,18,52,10,4,1,3)
  stamp(109,18,4,12,4,2,3)
 })
 place('sand',247,227)
 place('shoal',284,249)
 trail([[245,235],[251,239,'rock'],[255,245],[259,251],[276,251],[281,249],[294,246]])
 visitors([['Wingull',258,239],['Tentacool',253,250],['Magikarp',281,242]])
 place('islet',246,184)
 place('pool',296,194)
 place('skerry',341,210)
 trail([[245,180],[257,194],[299,191],[334,206],[348,211,'rock']])
 visitors([['Pelipper',252,198],['Wingull',338,217]])
 place('spit',488,185)
 place('islet',532,125)
 place('skerry',523,151)
 place('pool',486,205)
 trail([[482,186],[486,192,'rock'],[498,189],[529,122],[543,133],[530,149],[520,157]])
 visitors([['Luvdisc',530,138],['Corsola',497,199]])

 // Current lanes run into the original east-to-west flow toward Slateport.
 // The swimmers remain in sheltered water outside the fast lanes.
 view(405,234,64,44,'Pacifidlog currents',132)
 place('ridge',393,220)
 place('spur',419,228)
 place('chain',388,242)
 place('stack',402,229)
 place('spur',414,232)
 place('rock',412,238)
 place('foam',395,237)
 current(388,231,[[3,11],[1,14],[0,18],[3,26],[8,28],[17,29],[20,27]])
 current(413,239,[[10,16],[4,17],[1,15],[0,10],[3,8]])
 trail([[385,221],[390,222,'rock'],[395,228],[406,228],[414,225,'rock'],[424,231],[431,236],[399,243],[405,245],[410,243,'rock'],[420,249]])
 visitors([['Wailmer',382,237],['Tentacool',406,241],['Pelipper',415,221]])
 place('shoal',353,242)
 place('pool',449,210)
 place('islet',555,246)
 current(322,310,[[7,11],[4,16],[0,17],[1,14],[6,10]])
 place('spur',318,306)
 place('chain',302,315)
 trail([[348,239],[365,249],[456,216],[548,244],[568,249],[316,313],[323,317],[341,309],[344,312]])
 visitors([['Horsea',358,234],['Wingull',448,218],['Tentacool',308,307]])

 // Quiet southern water. A loose chain of pale sandbars and a Wailord
 // pod hints at the crossing to Southern Island without blocking the pier.
 view(404,378,68,46,'Southern crossing',133)
 cay(391,374,[[6,11],[3,14],[0,15],[0,12],[4,9]],stamp=>{
  stamp(105,16,48,8,2,1,4)
  stamp(105,14,50,9,4,1,2)
  stamp(125,43,17,5,5,2,2)
 })
 place('sand',413,369)
 place('shoal',432,388)
 place('chain',390,321)
 trail([[386,379],[393,384,'rock'],[406,383],[419,367],[424,369],[427,386],[388,319],[400,326]])
 visitors([['Wailord',410,390],['Wailmer',404,394],['Wailmer',415,396],['Wingull',403,371]])
 place('skerry',275,349)
 place('islet',303,383)
 place('sand',242,394)
 place('chain',190,398)
 place('spit',62,395)
 place('spur',20,388)
 trail([[273,354],[281,357],[300,379],[316,390],[247,400],[183,396],[201,401],[59,395],[72,401],[26,391]])
 visitors([['Wingull',265,348],['Pelipper',188,392],['Tentacool',57,400]])

 // East of the Frontier, outer ledges are broken by deeper channels.
 view(750,352,62,42,'Navel Rock shoals',129)
 place('shoal',732,342)
 place('pool',748,345)
 place('rift',760,351)
 place('shelf',782,333)
 place('spit',711,390)
 place('islet',650,313)
 place('pool',689,309)
 trail([[726,343],[732,350,'rock'],[741,353],[746,356],[779,351],[785,345,'rock'],[705,393],[722,396],[646,311],[661,320]])
 visitors([['Corsola',740,339],['Horsea',745,342],['Sharpedo',767,345],['Wingull',729,395]])
 return views
}
