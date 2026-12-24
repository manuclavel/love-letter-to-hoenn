// A chain of low shoals between the Route 105 reef and the headland
// below Littleroot. Positions are world metatiles, never route offsets.
export function marine({vacant,tile,guest,beach}){
 // Keep the entire footprint or omit it, including a one-tile channel
 // beyond its last bank. Cutting a stamp would sever its wave animation.
 function fits(x,y,w,h){
  for(let j=y-1;j<=y+h;j++)for(let i=x-1;i<=x+w;i++)if(!vacant(i,j))return false
  return true
 }
 // The tidal spit curls west at the south end. Keep at least two tiles
 // per step so each turn has a full inner and outer quadrant of surf.
 const shore=[
  [77,82],[77,82],[74,85],[74,85],[72,85],[72,85],
  [72,83],[72,83],[74,81],[74,81],[74,78],[74,78]
 ]
 function sand(x,y){
  const row=shore[y-310]
  return !!row&&x>=row[0]&&x<=row[1]
 }
 if(fits(72,310,14,12)){
  for(const [j,[left,right]] of shore.entries()){
   for(let x=left;x<=right;x++)beach(x,310+j,sand)
  }
  // Take whole palm columns from Route 105. The crown and foot have
  // sand underlays, so their bases must stay inside the foam border.
  tile('Route105',13,48,75,313,1,6)
  tile('Route105',14,52,76,314,1,4)
  tile('Route105',16,48,77,313,1,4)
  tile('Route105',14,50,78,312,1,2)
  tile('Route105',14,50,76,318,1,2)
  guest('Wingull',81,314)
 }
 // Build both rings of the western reef independently. The top layer
 // has a wet-sand border, and the shallows have their own wave corners.
 // Route 124 supplies the complete edges, Route 127 the inside northwest bend.
 if(fits(50,296,13,11)){
  const shelf=[[5,9],[3,10],[3,11],[1,11],[0,11],[0,12],[0,12],[1,12],[1,10],[3,8],[6,8]]
  const sandbar=[[5,8],[4,9],[3,9],[2,10],[2,10],[2,9],[4,8]]
  function ring(rows,top,corners,bends,edges,fill){
   const at=(u,v)=>!!rows[v]&&u>=rows[v][0]&&u<=rows[v][1]
   for(const [j,[l,r]] of rows.entries())for(let i=l;i<=r;i++){
    // The shallow border and wet sand are inset half a tile. Keep
    // all four quadrants of each animated edge, including the foam.
    const west=i===l,east=i===r,north=!at(i,j-1),south=!at(i,j+1)
    let src=fill
    if((north||south)&&(west||east))src=corners[2*Number(south)+Number(east)]
    else if(north||south||west||east)src=edges[north?0:south?1:west?2:3]
    else for(const [k,[dx,dy]] of [[-1,-1],[1,-1],[-1,1],[1,1]].entries()){
     if(!at(i+dx,j+dy)){src=bends[k];break}
    }
    tile(src[2]||'Route124',src[0],src[1],50+i,top+j)
   }
  }
  ring(shelf,296,[[56,37],[63,37],[55,43],[65,43]],[[56,39],[63,38],[56,43],[64,43]],
       [[57,37],[59,46],[55,40],[65,41]],[56,40])
  ring(sandbar,298,[[57,38],[62,38],[57,42],[63,43]],[[55,62,'Route127'],[62,39],[58,42],[62,43]],
       [[58,38],[59,44],[57,40],[63,40]],[59,40])
  tile('Route125',6,23,55,299,4,3)
  tile('Route125',43,17,53,301,2,2)
 }
 // A smaller palm-topped cay uses an unbroken Route 124 shore. Two
 // short trees and one rock fit entirely on the dry sand in its middle.
 if(fits(95,320,11,10)){
  tile('Route124',55,37,95,320,11,10)
  tile('Route105',16,48,99,322,1,4)
  tile('Route105',14,50,100,323,1,2)
  tile('Route125',43,17,101,324,2,2)
 }

 // Follow the sweep of the existing Route 105 rock chain, leaving the
 // dark-water lanes open between the three shoals and Route 106.
 for(const [x,y,size] of [
  [49,292,2],[52,291,3],[56,293,2],[60,293,1],
  [47,300,1],[48,305,2],[53,309,1],[57,311,2],
  [84,307,1],[88,312,2],[89,315,1],
  [91,319,2],[94,316,1],[98,316,3],[102,316,2],[106,318,1],
  [108,323,2],[107,326,1],
  [78,324,1],[81,325,2],[85,326,3],[89,325,1],
  [56,330,1],[59,328,2],[62,327,1],[66,325,3],[70,326,1]
 ]){
  if(size===3){
   if(fits(x,y,3,3))tile('Route107',20,3,x,y,3,3)
  }else if(fits(x,y,2,2))tile('Route105',7,size===1?0:2,x,y,2,2)
 }
 // Keep a full 3×3 water patch for each sighting plus clearance from
 // rocks, shoreline corners and other swimmers.
 for(const [species,x,y] of [
  ['Wailmer',65,296],['Wailmer',70,299],
  ['Tentacool',56,315],['Pelipper',87,320],['Wingull',99,332]
 ])if(fits(x-1,y-1,3,3))guest(species,x,y)
 return {x:78,y:314,w:64,h:52}
}
