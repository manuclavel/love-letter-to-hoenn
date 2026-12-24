// Compare every actor's reachable cells against the actual regional layers.
// Source collision checks run separately in scripts/check_motion.py.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const expected=require('../data/wildlife.json')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({reducedMotion:'reduce'})
  const url='http://127.0.0.1:8767/',errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.route(url,async r=>{
   const res=await r.fetch()
   const hook=`window.guard={world,pilots,regionLayers:regionLayers.map(a=>habitatLayers.get(a)||a),surface,sourceMaps,route130,island,tower,yard,landscape,frameMs,walker,spriteSheet,
    draw(fill,extra=null){
     // Use the real sprite anchors at native scale, including crop offsets.
     const rows=[]
     filled=fill;detail=extra;moving=false;z=1;x=512;y=1024;W=16384;H=10240
     window.inspectAnchor=(a,o,l,t)=>rows.push({a,o,l,t})
     drawObjects()
     delete window.inspectAnchor
     return rows
    }}`
   const body=(await res.text()).replace('visible.push({object:o,l,t,w,h,item:o.item,title:o.title,',
    'window.inspectAnchor?.(a,o,l+w/2-8-x,t+h-16-y+(detail===a?16*roomTop(a):0));$&').replace('</script>',hook+'</script>')
   await r.fulfill({response:res,body})
  })
  await p.goto(url)
  await p.waitForFunction(()=>window.guard)
  const result=await p.evaluate(async()=>{
   const paths=await(await fetch('/motion.json')).json()
   const {world,pilots,regionLayers,surface,sourceMaps,route130,island,tower,yard,landscape,frameMs,walker,spriteSheet,draw}=guard
   // Trainer Hill creates additional floors after sourceMaps is captured.
   const byFile=new Map([...sourceMaps,...world.extra.filter(a=>a.hill)].map(a=>[a.file,a]))
   const g=Object.assign(document.createElement('canvas'),{width:16,height:16}).getContext('2d',{willReadFrequently:true})
   const read=()=>new Uint32Array(g.getImageData(0,0,16,16).data.buffer)
   function tile(img,x,y){
    g.clearRect(0,0,16,16)
    g.drawImage(img,x,y,16,16,0,0,16,16)
    return read()
   }
   const same=(lhs,rhs,start=0)=>lhs.subarray(start).every((v,i)=>v===rhs[i+start])
   const counts={regional:0,original:0,separate:0,mirage:0,positions:0}
   // Reproduce the King's Rock boy's old route, including the frame at tick 2080.
   const city=byFile.get('MossdeepCity')
   const boy=city.objects.find(o=>o.x===23&&o.y===13&&o.asset==='people-boy_2.png')
   if(boy?.title!=="King's Rock Boy")throw Error('Missing King’s Rock boy')
   const visited=new Set()
   for(let tick=0;tick<20000;tick++){
    const {dx,dy}=walker(city,boy,(tick+.5)*frameMs/16)
    if(!(dx>=-16&&dy>=-16&&dx<=0&&dy<=0))throw Error('Mossdeep tree at tick '+tick)
    if(!(dx%16||dy%16))visited.add(dx+','+dy)
   }
   if(visited.size!==4)throw Error('King’s Rock boy lost his walk')
   // Compare all rendered sprite frames, including horizontal flips.
   // Only the pixels behind the foreground may become transparent.
   let masks=0
   for(const a of sourceMaps)for(const o of a.objects){
    if(!o.cover)continue
    for(const flip of [false,true]){
     const sheet=spriteSheet(o,{sheet:o.sheet,flip})
     const ctx=sheet.getContext('2d',{willReadFrequently:true})
     const original=document.createElement('canvas')
     original.width=sheet.width;original.height=sheet.height
     const raw=original.getContext('2d')
     raw.drawImage(o.sheet,0,0)
     const expected=new Uint32Array(raw.getImageData(0,0,sheet.width,sheet.height).data.buffer)
     for(const [x,y,length] of o.cover)for(let i=x;i<x+length;i++){
      for(let f=0;f<sheet.width;f+=o.w)expected[(o.h-16+y)*sheet.width+f+(flip?o.w-1-i:i)]=0
     }
     if(!same(expected,new Uint32Array(ctx.getImageData(0,0,sheet.width,sheet.height).data.buffer)))throw Error('Mask '+a.file+' '+o.title)
    }
    masks++
   }
   if(!masks)throw Error('Regenerate the local sprite index')
   counts.masks=masks
   // Check every intermediate pixel, including turns and long pauses.
   // The segment containing a pose must be an edge in the checked graph.
   const wild=[]
   // Expected picture slots from Emerald's object_event_pic_tables.h.
   // Each direction lists its standing frame followed by both stepping frames.
   const facing=[[0,0,0],[1,1,1],[2,2,2]]
   const native={
    Pikachu:facing,Kecleon:facing,Zigzagoon:facing,Skitty:facing,
    Wingull:[[0,1,1],[2,3,3],[4,5,5]],
    Poochyena:[[0,3,4],[1,5,6],[2,7,8]]
   }
   let walks=0,overworld=0
   for(const a of sourceMaps)for(const source of a.objects){
    const graph=source.path?.graph??paths[a.file]?.[source.x+','+source.y]?.graph
    if(!graph?.['0,0'])continue
    walks++
    const o={...source}
    const poses=o.encounter&&native[o.title]
    if(poses){
     overworld++
     const size=o.title==='Poochyena'?32:16
     const width=(Math.max(...poses.flat())+1)*size
     if(o.anim!=='sAnimTable_Standard:sPicTable_'+o.title||o.w!==size||o.h!==size||
        o.sheet.width!==width||o.sheet.height!==size||o.frame!==poses[0][0]||o.flip)
      throw Error('Wrong field sprite '+o.title)
    }else if(o.encounter&&o.anim!=='WildIcon')throw Error('Missing icon fallback '+o.title)
    let x=0,y=0,moved=false,frames=0
    for(let i=0;i<4096;i++){
     const tick=i+(i>=2048?36000:0)
     const {dx,dy,frame,flip,dir,walking,elapsed,leg}=walker(a,o,(tick+.5)*frameMs/16)
     if(o.encounter){
      if(!Number.isInteger(frame)||frame<0||(frame+1)*o.w>o.sheet.width||o.h>o.sheet.height)
       throw Error('Missing frame '+o.title)
      if(poses){
       const row=poses[dir==='D'?0:dir==='U'?1:2]
       const slot=walking&&elapsed<8?(leg<0?1:2):0
       if(frame!==row[slot]||flip!==(dir==='R'))throw Error('Wild pose '+[o.title,dir,tick])
      }
      frames|=1<<frame
      if(dx||dy)moved=true
     }
     const key=Math.floor(dx/16)+','+Math.floor(dy/16)
     const legal=graph[key]
     if(legal===undefined||(dx%16&&dy%16)||(dx%16&&!legal.includes('R'))||(dy%16&&!legal.includes('D'))){
      throw Error('Off path '+a.file+' '+o.title+' '+[dx,dy,tick])
     }
     if(i!==2048&&Math.abs(x-dx)+Math.abs(y-dy)>4)throw Error('Jump '+a.file+' '+o.title)
     x=dx;y=dy
    }
    if(o.encounter){
     const allFrames=(1<<(o.sheet.width/o.w))-1
     if(!moved||frames!==allFrames||(!poses&&frames!==3)||o.path.move!=='WANDER_AROUND')
      throw Error('Wild animation '+[o.title,o.source,frames,allFrames])
     wild.push(o.source+'/'+o.title)
    }
   }
   if(!walks)throw Error('Missing movement graphs')
   counts.walks=walks
   const actor=({o})=>o.kind==='people'||o.kind==='pokemon'
   const checks=[]
   function collect(rows,mode){
    for(const {a,o,l,t} of rows.filter(actor)){
     // Habitat actors use world coordinates and may cross chunk seams.
     const habitat=a===pilots.actors
     const home=habitat?pilots.ground(o,l,t):
      a===route130&&o.path?island:a.motionSource||byFile.get(a.file)
     const crop=a.file==='MtChimney-Peak'?(o.y<20?8:9):0
     const key=o.x+','+o.y
     const graph=o.path?.graph??paths[home.file]?.[key]?.graph??{}
     const where=(home.file||'Habitat '+o.title)+' '+key
     if(l!==a.x+16*o.x||t!==a.y+16*o.y-crop)throw Error('Displaced anchor '+where)
     counts[mode]++
     if(mode!=='regional')continue
     const offsets=new Set(['0,0',...Object.keys(graph)])
     for(const pos of offsets){
      const [i,j]=pos.split(',').map(Number)
      // The 64px summit sprite is centered on the tower roof.
      const x=l+16*i,y=t+16*j-(a===tower.actor?16:0)
      const src=habitat?pilots.ground(o,x,y):home
      let u=habitat?x-src.x:16*(o.x+i)
      const v=habitat?y-src.y:16*(o.y+j)-crop
      // Lilycove's compact terrace keeps the walker's original path key.
      // Compare the actual floor donors for each occupied column.
      if(src.file==='LilycoveCity_DepartmentStoreRooftop'){
       const column=x/16-503
       const donor={2:2,3:4,5:3,6:4,7:3}[column]
       if(donor===undefined)throw Error('Outside terrace patrol '+where)
       u=16*donor
      }
      // Compare both 8px margins of wide walkers too. Two adjacent
      // 16px samples cover each margin and the center of the sprite.
      // At a chunk seam only the center tile belongs to this donor.
      const margin=offsets.size>1&&(!habitat||u>=8&&u+24<=src.w)?(o.w-16)/2:0
      for(const shift of margin?[-margin,margin]:[0]){
       const layers=regionLayers.filter(r=>r.x<x+shift+16&&r.y<y+16&&r.x+r.w>x+shift&&r.y+r.h>y).map(r=>r===route130&&island?island:surface.get(r)||r)
       if(!layers.length)throw Error('Missing ground '+where)
       checks.push({a,src,x:x+shift,y,u:u+shift,v,layers,where:where+' + '+pos,stationary:offsets.size===1})
      }
      counts.positions++
     }
    }
   }
   collect(draw(true),'regional')
   collect(draw(false),'original')
   for(const a of world.extra)if(!a.sourceOnly&&!a.regionalOnly)collect(draw(false,a),'separate')
   counts.samples=checks.length
   for(const time of [null,...Array.from({length:8},(_,i)=>(i+.5)*frameMs)]){
    const image=a=>time!==null&&landscape(a,time)||a.img
    for(const {a,src,x,y,u,v,layers,where,stationary} of checks){
     // Without any overlying paint, both views use the same animated image.
     if(time!==null&&src!==route130&&layers.at(-1)===src&&src.x+u===x&&src.y+v===y)continue
     const native=tile(image(src),u,v)
     if(src===route130&&island){
      if(!same(native,tile(image(island),u,v)))throw Error('Mirage Island covered '+where)
      if(time===null)counts.mirage++
     }
     g.clearRect(0,0,16,16)
     for(const r of layers)g.drawImage(image(r),r.x-x,r.y-y)
     const actual=read()
     if(same(actual,native))continue
     // The repositioned swimmers use different phases of legal open water.
     if(src.file==='Route126'&&[[7,0],[26,1],[26,2]].some(([i,j])=>same(actual,tile(image(src),i*16,j*16))))continue
     if(stationary){
      if(yard.actors.includes(a)&&[[38,0],[36,7]].some(([i,j])=>same(actual,tile(image(yard.route),i*16,j*16))))continue
      if(a===tower.actor&&same(actual,tile(image(src),14*16,6*16)))continue
      // The shifted summit crosses two rows of the source capture.
      // Compare the seven rows under the feet with the original safe floor.
      if(a.file==='MtChimney-Peak'&&(same(actual,native,9*16)||same(actual,tile(image(src),13*16,18.5*16),9*16)))continue
     }
     throw Error('Ground changed beneath '+where+' at '+[x/16,y/16,time])
    }
   }
   return {...counts,wild,overworld}
  })
  const {wild,...counts}=result
  assert.deepEqual(wild.sort(),Object.entries(expected).flatMap(([name,group])=>group.map(([title])=>name+'/'+title)).sort())
  console.log({...counts,roaming:wild.length})
  assert(result.regional&&result.original&&result.separate&&result.mirage&&result.positions>result.regional)
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
