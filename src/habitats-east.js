// All coordinates are in world metatiles. Leave the boundary of each
// clearing on the 2×2 canopy grid, even where the interior follows a
// single-tile bank, a footpath, or a clump of long grass.
export function east({clear,tile,guest,berry}){
 const views=[]
 function view(x,y,w,h,label,route){views.push({x,y,w,h,label,route})}
 function opening(left,top,rows){
  const spans=rows.map(([a,b])=>[left+a,left+b])
  for(const [j,[l,r]] of spans.entries()){
   if(!clear(l,top+j*2,r-l,2))throw Error('Protected eastern terrain at '+[l,top+j*2])
  }
  for(const [j,[l,r]] of spans.entries())
   for(let x=l;x<r;x++)for(let y=top+j*2;y<top+j*2+2;y++)tile('LittlerootTown',10,0,x,y)
 }
 const tuft=(x,y)=>tile('Route101',2,2,x,y)
 function grass(x,y,rows){
  rows.forEach(([a,b],i)=>{for(let j=a;j<b;j++)tuft(x+j,y+i)})
 }
 function flowers(...points){
  for(const [x,y] of points)tile('Route123',13,12,x,y)
 }
 // Route 119 pairs every southern edge with a separate root tile.
 function reeds(x,y,columns){
  columns.forEach(([a,b],i)=>{
   for(let j=a;j<b;j++)tile('Route119',21,117,x+i,y+j)
   tile('Route119',19,118,x+i,y+b)
  })
 }
 function palm(x,y){
  for(let i=0;i<3;i++){
   tile('Route103',51,5,x+i,y)
   tile('Route103',51,6,x+i,y+1)
   tile('Route103',63,5,x+i,y+6)
  }
  tile('FortreeCity',12,6,x,y+2,3,4)
 }
 const rock=(x,y)=>tile('Route120',3,50,x,y,2,2)
 const pool=(x,y)=>tile('Route120',3,28,x,y,2,2)
 const poolBend=(x,y)=>tile('Route120',8,31,x,y,3,3)
 function turf(x,y){
  tile('Route101',7,9,x+2,y,3)
  tile('Route101',5,10,x,y+1,5,3)
 }
 function rail(x,y,n){
  tile('Route121',46,4,x,y)
  for(let j=1;j<n-1;j++)tile('Route121',47,4,x+j,y)
  tile('Route121',64,4,x+n-1,y)
 }
 // Fortree's palms descend into the wet valley between Routes 119 and
 // 120. Keep a break between the two stands for rain pools and a trail.
 opening(334,26,[[4,14],[2,18],[0,20],[0,20],[2,18],[4,20],[6,18]])
 opening(338,40,[[0,16],[0,18],[2,14],[2,8]])
 palm(338,26)
 palm(341,27)
 palm(349,29)
 poolBend(345,28)
 pool(347,32)
 pool(344,36)
 poolBend(349,38)
 reeds(337,33,[[1,2],[0,3],[0,3],[1,4],[1,3],[2,4]])
 reeds(342,41,[[0,3],[0,4],[1,4],[0,3],[1,2]])
 reeds(350,41,[[1,2],[0,2],[0,2]])
 flowers([344,27],[347,27],[348,30],[341,38],[343,37],[345,39],[347,42])
 guest('Tropius',345,33)
 guest('Oddish',347,37)
 guest('Kecleon',341,42)
 view(345,36,36,32,'Palms below Fortree','FortreeCity')

 // On the far side of the tree houses, the palms give way to a windy
 // rock garden along the high edge north of Route 120.
 opening(366,-12,[[12,22],[2,26],[0,28],[2,26],[2,16]])
 rock(371,-9)
 rock(376,-7)
 rock(382,-11)
 rock(385,-10)
 pool(380,-8)
 poolBend(387,-8)
 reeds(373,-9,[[0,1],[0,2],[1,2]])
 grass(389,-9,[[0,2],[1,4],[2,5],[1,3]])
 flowers([379,-11],[381,-10],[378,-5],[383,-7])
 guest('Absol',379,-5)
 guest('Swablu',370,-6)

 // A string of rain-fed clearings on the ridge across the river.
 opening(270,6,[[2,8],[0,10],[0,8],[2,10],[0,10],[0,8],[2,6]])
 reeds(271,8,[[0,2],[1,3],[0,3],[0,2],[1,2]])
 pool(276,9)
 poolBend(272,14)
 flowers([275,7],[278,13],[275,16])
 guest('Nuzleaf',276,13)
 opening(260,44,[[6,14],[0,18],[2,18],[8,16]])
 pool(262,47)
 reeds(265,45,[[1,2],[0,3],[0,3],[1,4],[0,3]])
 poolBend(274,46)
 flowers([270,45],[274,49],[273,50])
 guest('Gloom',271,48)
 opening(258,98,[[6,16],[0,18],[2,20],[4,18],[10,14]])
 reeds(260,100,[[0,2],[0,3],[1,3],[0,3],[0,4],[1,3]])
 poolBend(270,99)
 pool(273,103)
 grass(266,104,[[0,3],[1,5],[2,4]])
 flowers([266,99],[267,100],[269,101],[272,104])
 guest('Linoone',268,102)
 // Wide safari grass backed by the southern trees of the reserve.
 // Reuse a complete branch of the Route 121 fence on each side.
 opening(404,62,[[4,20],[2,26],[0,28],[2,28],[2,26],[6,22],[10,18]])
 grass(406,64,[[1,4],[0,5],[0,6],[1,8],[1,6],[2,5]])
 grass(423,65,[[1,5],[0,6],[0,8],[1,7],[2,7],[4,6]])
 turf(415,64)
 rail(410,71,6)
 rail(420,71,5)
 pool(417,69)
 flowers([414,63],[417,63],[413,65],[421,65],[422,66],[412,70],[415,72],[419,73],[420,72])
 guest('Doduo',410,67)
 guest('Natu',414,68)
 guest('Girafarig',421,68)
 guest('Pikachu',426,67)
 view(418,68,42,28,'Safari grasslands','SafariZone')
 opening(446,70,[[6,28],[0,30],[2,28]])
 grass(448,72,[[0,5],[0,7],[1,6]])
 rail(463,71,7)
 flowers([456,71],[458,72],[461,71],[464,72],[466,72],[471,73])
 guest('Wobbuffet',460,73)
 guest('Natu',472,72)

 // A rocky hollow leads to the pools on Route 120. Keep the rocks in
 // clusters rather than filling the narrow gap between the hills.
 opening(324,90,[[6,12],[2,12],[0,10],[0,12],[2,10],[4,12],[6,12]])
 rock(332,91)
 rock(327,94)
 rock(329,93)
 poolBend(330,99)
 pool(333,100)
 flowers([326,96],[327,97],[331,98])
 guest('Mightyena',331,96)
 opening(324,116,[[8,18],[4,24],[2,28],[0,26],[0,24],[4,26],[6,28],[12,26],[14,20]])
 palm(333,117)
 reeds(326,121,[[1,3],[0,3],[0,4],[1,5],[0,4],[1,3]])
 pool(337,119)
 poolBend(340,120)
 pool(339,124)
 pool(345,124)
 poolBend(347,121)
 poolBend(342,129)
 grass(333,126,[[1,3],[0,4],[0,6],[2,5]])
 reeds(347,127,[[1,3],[0,3],[0,2]])
 flowers([337,124],[337,125],[342,127],[345,127],[347,126],[340,131])
 guest('Kecleon',335,125)
 guest('Tropius',343,125)
 view(339,124,40,28,'Rain pools near Route 119','Route119')

 // Split the grass in tall winding swathes as on Route 120. At the
 // eastern end a hidden thicket occupies a complete 3×2 native patch.
 opening(362,116,[[10,18],[4,24],[0,28],[2,32],[2,30],[6,32],[4,30],[8,26],[18,26]])
 reeds(365,120,[[1,3],[1,4],[0,4],[0,5],[1,5],[0,6],[1,6],[2,5]])
 reeds(375,117,[[1,4],[0,4],[0,3],[1,3],[1,4],[2,4],[2,5]])
 reeds(383,121,[[2,5],[1,5],[0,5],[0,6],[0,6],[0,5],[1,4],[1,4]])
 tile('Route120',25,9,385,123,3,2)
 pool(375,126)
 poolBend(377,128)
 rock(382,131)
 grass(388,128,[[1,4],[0,3]])
 flowers([373,123],[374,124],[378,126],[381,127],[382,129],[386,130])
 guest('Mightyena',375,123)
 guest('Oddish',380,125)
 guest('Poochyena',389,127)

 // The Berry Master's fenced beds continue in a clearing south of
 // Route 123. A second gap opens onto the unfenced flower meadow.
 opening(344,168,[[6,18],[2,22],[2,26],[0,22],[2,24],[4,32],[8,34],[6,32],[10,32],[16,28],[20,26]])
 tile('Route123',10,2,350,171,10,6)
 for(const [i,x] of [351,352,354,355,357,358].entries()){
  berry(x,172,i+2)
  berry(x,174,i+8)
 }
 grass(345,173,[[1,4],[0,3],[0,4],[1,4],[2,4]])
 flowers([349,173],[349,175],[351,177],[353,177],[356,177],[359,177],
  [360,174],[361,173],[362,174],[351,170],[354,170],[357,170])
 turf(361,179)
 turf(370,181)
 grass(354,182,[[1,4],[0,6],[2,7],[4,6]])
 flowers([362,183],[363,185],[364,184],[366,185],[367,185],[369,181],
  [370,180],[372,179],[369,184],[367,183],[365,178],[364,177])
 guest('Skitty',362,176)
 guest('Plusle',355,180)
 guest('Minun',359,181)
 guest('Oddish',367,181)
 view(361,178,46,34,'Berry fields on Route 123','Route123')
 opening(396,164,[[6,16],[2,20],[0,22],[0,18],[4,16],[10,14]])
 turf(402,166)
 grass(397,168,[[1,3],[0,5],[0,4],[3,5]])
 grass(410,166,[[1,5],[0,5],[0,7],[2,7]])
 flowers([406,171],[404,172],[407,173],[411,171],[410,172],[407,166],[409,165])
 guest('Gloom',408,169)
 // The terraces give way to a stony flower cape across Mt. Pyre.
 opening(480,138,[[8,16],[4,20],[2,18],[0,20],[2,20],[4,16],[2,16],[8,14]])
 turf(484,142)
 rock(494,141)
 rock(496,143)
 rock(489,150)
 grass(483,147,[[1,4],[2,6],[1,5],[0,4]])
 flowers([488,141],[489,142],[490,144],[492,146],[493,145],[494,146],
  [491,149],[492,151],[494,150],[488,146],[486,146],[487,146])
 guest('Shuppet',491,141)
 guest('Vulpix',490,147)
 view(490,146,34,32,'Cape east of Mt. Pyre','Route122')

 // A low island meadow lies between Slateport and the southern currents.
 opening(272,212,[[6,16],[0,24],[2,26],[4,26],[2,22],[10,18]])
 turf(280,215)
 grass(275,214,[[1,3],[0,3],[0,4],[1,5],[3,5]])
 grass(289,215,[[0,4],[0,6],[2,6],[3,6],[4,5]])
 rock(286,219)
 flowers([281,214],[283,214],[284,219],[283,220],[285,221],[288,221],[289,220])
 guest('Taillow',282,217)
 guest('Electrike',287,216)
 view(285,218,40,28,'Meadow east of Slateport','SlateportCity')

 // On the outlying islands leave the beach line empty. Rock clusters
 // mark exposed headlands, with flowers tucked into their lee.
 opening(498,322,[[0,8],[0,12],[2,14],[4,14],[6,12]])
 rock(500,323)
 rock(502,324)
 grass(506,326,[[1,4],[0,4],[0,5],[2,6]])
 flowers([504,323],[505,325],[504,327],[505,329])
 guest('Wingull',505,327)
 opening(704,346,[[2,8],[0,8],[0,10],[2,10],[0,8],[0,10],[2,8],[2,6]])
 turf(706,349)
 rock(706,356)
 rock(710,354)
 flowers([705,349],[706,348],[710,353],[708,354],[706,354],[708,358])
 guest('Pelipper',708,351)
 return views
}
