// Terrain frames, motion paths and actor metadata are independent.
const atlas=new Image()
atlas.src='/animations/tiles.png'
const [paths,{actors,initial,rules,wildlife,eon,trainerHill},
 {groups,locations,variants,doors,peakPatches,stillOcean={},stillOceanEdges={}}]=await Promise.all([
 fetch('/motion.json').then(r=>r.json()),
 fetch('/animations/actors.json').then(r=>r.json()),
 fetch('/animations/tiles.json').then(r=>r.json()),
 atlas.decode()
])
export {wildlife,eon,trainerHill}
if(peakPatches)locations['MtChimney-Peak']=peakPatches
export const frameMs=16000/59.7275
const vectors={U:[0,-1],R:[1,0],D:[0,1],L:[-1,0]}
const states=new WeakMap()
function choose(s,values){
 s.seed=(Math.imul(s.seed,1103515245)+24691)>>>0
 return values[(s.seed>>>16)%values.length]
}
function advance(s,r){
 s.x+=s.dx;s.y+=s.dy;s.dx=s.dy=0
 const {mode,dirs,graph}=r
 const [choices,delays]=rules[r.move]||[]
 const legal=graph[s.x+','+s.y]||''
 s.start=s.end
 s.duration=0
 if(mode==='rotate'||mode==='turn'){
  if(!s.dir)s.dir=s.first
  else if(mode==='rotate')s.dir=dirs[(dirs.indexOf(s.dir)+1)%4]
  else s.dir=choose(s,choices)
  s.end+=mode==='rotate'?48:choose(s,delays)
  return
 }
 if(mode==='wander'){
  if(!s.dir){
   s.dir=s.first
   s.end+=choose(s,delays)
   return
  }
  s.dir=choose(s,choices)
  if(!legal.includes(s.dir)){s.end+=choose(s,delays);return}
 }else if(mode==='step'){
  s.dir=dirs[0]
 }else{
  if(!s.x&&!s.y&&s.index===dirs.length-1)s.index=0
  for(let i=0;i<dirs.length&&!legal.includes(dirs[s.index]);i++)s.index=(s.index+1)%dirs.length
  s.dir=dirs[s.index]
 }
 if(legal.includes(s.dir))[s.dx,s.dy]=vectors[s.dir]
 s.duration=r.move.startsWith('RUN')?4:r.move.startsWith('JOG')?8:r.move.includes('SLOWLY')?32:16
 s.end+=s.duration+(mode==='wander'?choose(s,delays):0)
 s.leg*=-1
}
export function pose(a,o,t){
 // Share one clock between both views of the island. Each orbit sample
 // is the center of a native 32px frame in the forest clearing.
 if(o.orbit!==undefined){
  const tick=Math.floor(t*16/frameMs)+o.orbit
  const [cx,cy,dir]=eon.orbit[tick%eon.orbit.length]
  return {dx:cx-(o.x*16+8),dy:cy-o.y*16,dir,walking:true,elapsed:tick,leg:-1,duration:16}
 }
 const r=o.path??paths[a.file]?.[o.x+','+o.y]
 if(!r)return
 let s=states.get(o)
 const tick=Math.floor(t*16/frameMs)
 if(!s||tick<s.start){
  const seed=(o.x*7919+o.y*331+17)>>>0
  s={seed,first:({SOUTH:"D",NORTH:"U",WEST:"L",EAST:"R"})[initial[r.move]]||r.dirs[0],x:0,y:0,dx:0,dy:0,index:0,leg:1,end:tick}
  states.set(o,s)
 }
 // Offscreen actors resume at their previous tile without replaying hours.
 if(tick-s.end>512)s.end=tick
 while(tick>=s.end)advance(s,r)
 const progress=s.duration?Math.min(1,(tick-s.start)/s.duration):0
 return {dx:s.x*16+s.dx*Math.floor(progress*16),dy:s.y*16+s.dy*Math.floor(progress*16),
  dir:s.dir,walking:progress<1&&s.duration>0,elapsed:tick-s.start,leg:s.leg,duration:s.duration}
}

export function walker(a,o,t){
 const table=actors[o.anim]
 if(!table)return
 const p=pose(a,o,t)
 if(!p)return
 const action=!p.walking?'FACE':p.duration===4?'GO_FASTER':p.duration===8?'GO_FAST':'GO'
 const seq=table[action+p.dir]
 if(!seq)return
 const length=seq.reduce((sum,c)=>sum+c[1],0)
 let cursor=(Math.floor(p.elapsed/(p.duration===32?2:1))+(p.leg>0?length/2:0))%length
 for(const [frame,duration,flip] of seq){
  if(cursor<duration)return {...p,frame,flip,sheet:o.sheet}
  cursor-=duration
 }
}

// Resolve staggered VRAM writes on the 256-tick tileset timer. The two
// halves of a shore patch can change independently within a single wave.
function phase(tick,period,offset,lag,count,alternate=0){
 const timer=((tick-offset)&255)
 const n=(Math.floor(timer/period)-lag)&65535
 return alternate&&n>=count?count+n%alternate:n%count
}
// Index the original 8px patches for terrain assembled from multiple maps.
export function patchIndex(file){
 const index=new Map()
 for(const [id,xy] of Object.entries(locations[file]??{})){
  for(let i=0;i<xy.length;i+=2)index.set(xy[i+1]*65536+xy[i],id)
 }
 return (x,y)=>index.get(y*65536+x)
}
// Match the paused wave phase on both sides of a map boundary without
// changing the original files. The edge of the viewport uses the same
// four animation patches as the generated sea, including the frame timer.
export function oceanTile(areas){
 const img=Object.assign(document.createElement('canvas'),{width:16,height:16})
 const source=areas.find(a=>a.file==='Route109')
 img.getContext('2d').drawImage(source.img,32,0,16,16,0,0,16,16)
 for(const a of areas){
  const xy=stillOcean[a.file]??[],edges=stillOceanEdges[a.file]??[]
  if(!xy.length&&!edges.length)continue
  const copy=Object.assign(document.createElement('canvas'),{width:a.w,height:a.h})
  const ctx=copy.getContext('2d')
  ctx.drawImage(a.img,0,0)
  for(let i=0;i<xy.length;i+=2)ctx.drawImage(img,xy[i],xy[i+1])
  // At a mixed bank, only the open quadrant takes the paused sea phase.
  for(let i=0;i<edges.length;i+=2){
   const x=edges[i],y=edges[i+1]
   ctx.drawImage(img,x%16,y%16,8,8,x,y,8,8)
  }
  a.img=copy
 }
 const index=patchIndex(source.file),patches={}
 for(const y of [0,8])for(const x of [0,8])(patches[index(32+x,y)]??=[]).push(x,y)
 return {img,w:16,h:16,patches}
}
// Small transparent overlays for the doors placed by Emerald scripts.
// Each ocean quadrant runs on the same clock as its parent route.
export function scriptedDoors(){
 return doors.map(({route,side,x,y,stamps,patches})=>{
  const w=Math.max(...stamps.map(s=>s[0]))+8,h=Math.max(...stamps.map(s=>s[1]))+8
  const img=Object.assign(document.createElement('canvas'),{width:w,height:h})
  const ctx=img.getContext('2d')
  for(const [u,v,id] of stamps)stamp(ctx,id,u,v)
  return {route,side,x,y,layer:{img,w,h,patches}}
 })
}
// Keep the normal capture intact. Alternate layouts have independent
// animation caches so ocean patches cannot paint over the island.
export function alternateLayout(area,file){
 const cells=variants?.[file]
 if(!cells)return null
 const img=Object.assign(document.createElement('canvas'),{width:area.w,height:area.h})
 const ctx=img.getContext('2d')
 ctx.drawImage(area.img,0,0)
 for(const [x,y,start] of cells)for(let q=0;q<4;q++){
  const tile=start+q
  ctx.drawImage(atlas,tile%128*8,Math.floor(tile/128)*8,8,8,x+q%2*8,y+(q>>1)*8,8,8)
 }
 return {...area,img,file}
}
// Coalesce repeated 16px metatiles, keeping each quadrant's original timer.
// A mixed edge (one or more static quadrants) keeps the 8px draw path.
const plans=new WeakMap(),patterns=new Map()
function renderPlan(a,by){
 if(plans.has(a))return plans.get(a)
 const entries=Object.entries(by)
 const w=a.w/8,h=a.h/8
 if(w%2||h%2||groups.length>=4096||entries.reduce((n,[,xy])=>n+xy.length,0)<1000)
  return entries.map(([id,xy])=>({group:groups[id],xy}))
 const grid=new Uint16Array(w*h),runs=new Map(),edges=new Map()
 for(const [id,xy] of entries){
  for(let i=0;i<xy.length;i+=2)grid[(xy[i]+xy[i+1]*w)/8]=Number(id)+1
 }
 function single(id,x,y){
  if(!id)return
  if(!edges.has(id))edges.set(id,{group:groups[id-1],xy:[]})
  edges.get(id).xy.push(x*8,y*8)
 }
 for(let y=0;y<h;y+=2){
  let previous=null
  for(let x=0;x<w;x+=2){
   const i=y*w+x,l=grid[i],r=grid[i+1],b=grid[i+w],d=grid[i+w+1]
   if(!l||!r||!b||!d){
    previous=null
    single(l,x,y);single(r,x+1,y);single(b,x,y+1);single(d,x+1,y+1)
    continue
   }
   // Four 12-bit group IDs fit exactly into a JS number.
   const key=((l*4096+r)*4096+b)*4096+d
   let run=runs.get(key)
   if(!run){
    run={quads:[l,r,b,d].map(id=>groups[id-1]),rects:[],count:0}
    runs.set(key,run)
   }
   run.count++
   if(previous===run)run.rects.at(-1).w+=16
   else run.rects.push({x:x*8,y:y*8,w:16,h:16})
   previous=run
  }
 }
 for(const run of runs.values()){
  const above=new Map(),merged=[]
  for(const rect of run.rects){
   const key=rect.x*(a.w+1)+rect.w,last=above.get(key)
   if(last&&last.y+last.h===rect.y)last.h+=16
   else {above.set(key,rect);merged.push(rect)}
  }
  run.rects=merged
 }
 const plan=[...edges.values(),...runs.values()]
 plans.set(a,plan)
 return plan
}
function frame(group,tick){
 const [period,offset,lag,count,alt,start,,upper]=group
 let index=phase(tick,period,offset,lag,count,alt)
 if(upper)index=index*upper[3]+phase(tick,upper[0],upper[1],upper[2],upper[3])
 return start+index
}
function stamp(ctx,id,x,y){
 ctx.drawImage(atlas,id%128*8,Math.floor(id/128)*8,8,8,x,y,8,8)
}
function drawRun(ctx,entry,tick){
 const ids=entry.quads.map(q=>frame(q,tick))
 const key=ids.join(',')
 if(entry.last===key)return
 entry.last=key
 if(entry.count<12){
  for(const r of entry.rects)for(let y=r.y;y<r.y+r.h;y+=16)for(let x=r.x;x<r.x+r.w;x+=16)
   for(let j=0;j<4;j++)stamp(ctx,ids[j],x+j%2*8,y+(j>>1)*8)
  return
 }
 let pattern=patterns.get(key)
 if(!pattern){
  const c=Object.assign(document.createElement('canvas'),{width:16,height:16})
  const brush=c.getContext('2d')
  ids.forEach((id,i)=>stamp(brush,id,i%2*8,(i>>1)*8))
  pattern=ctx.createPattern(c,'repeat')
  patterns.set(key,pattern)
 }
 ctx.fillStyle=pattern
 for(const {x,y,w,h} of entry.rects)ctx.fillRect(x,y,w,h)
}
const layers=new Map()
export function landscape(a,t){
 const locationsByGroup=a.patches??locations[a.file]
 if(!locationsByGroup||!Object.keys(locationsByGroup).length)return
 const tick=Math.floor(t*16/frameMs)
 let state=layers.get(a)
 if(!state){
  const canvas=Object.assign(document.createElement('canvas'),{width:a.w,height:a.h})
  const ctx=canvas.getContext('2d')
  ctx.drawImage(a.img,0,0)
  state={ctx,entries:renderPlan(a,locationsByGroup).map(e=>({...e,last:null}))}
 }else layers.delete(a)
 layers.set(a,state)
 // A wide viewport can touch dozens of chunks per frame. Protect recent
 // layers, but trim stale ones even on a hit: a closer view may never
 // request a new layer after the regional view has populated the cache.
 while(layers.size>12){
  const oldest=layers.keys().next().value
  if(tick-layers.get(oldest).tick<=6)break
  layers.delete(oldest)
 }
 if(state.tick===tick)return state.ctx.canvas
 state.tick=tick
 for(const entry of state.entries){
  if(entry.quads){drawRun(state.ctx,entry,tick);continue}
  const {group,xy}=entry,tile=frame(group,tick)
  if(entry.last===tile)continue
  entry.last=tile
  for(let i=0;i<xy.length;i+=2)stamp(state.ctx,tile,xy[i],xy[i+1])
 }
 return state.ctx.canvas
}
