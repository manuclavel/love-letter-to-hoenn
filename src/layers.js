import {bindKeys,selectSound} from './emerald.js'

const choices=[
 ['regional','REGIONAL'],['rain','RAIN'],
 ['drought','DROUGHT'],['crisis','WEATHER CRISIS']
]
const tick=1000/59.7275
const crisisPhase=t=>Math.floor(t/601)%2
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const motionOK=()=>!reduced.matches
const mod=(n,d)=>(n%d+d)%d

export function createWeather({scene,areas,views,redraw}){
 let mode='regional',data,epoch=0,time=0
 const panel=document.createElement('div')
 panel.id='map-weather'
 panel.innerHTML=`<button id="weather-button" aria-label="Weather" aria-expanded="false" aria-haspopup="menu" aria-controls="weather-menu" aria-keyshortcuts="V"><svg aria-hidden="true" viewBox="0 0 16 16" shape-rendering="crispEdges">
  <path fill="#cb6019" d="M7 0h2v3H7zM7 13h2v3H7zM0 7h3v2H0zM13 7h3v2h-3zM2 2h2v2H2zM12 2h2v2h-2zM2 12h2v2H2zM12 12h2v2h-2zM6 3h4v1h2v2h1v4h-1v2h-2v1H6v-1H4v-2H3V6h1V4h2z"/>
  <path fill="#ffb521" d="M6 4h4v1h1v1h1v4h-1v1h-1v1H6v-1H5v-1H4V6h1V5h1z"/>
  <path fill="#ffdf39" d="M6 4h4v1h1v4h-1v1H5V9H4V6h1V5h1z"/>
  <path fill="#fffbd6" d="M6 5h2v1H6v2H5V6h1z"/>
 </svg></button>
 <div id="weather-menu" role="menu" aria-label="Weather" class="panel" hidden></div>`
 scene.append(panel)
 const button=panel.firstElementChild,menu=panel.lastElementChild
 function sync(){
  const selected=menu.querySelector('[data-weather="'+mode+'"]')
  for(const row of menu.children)row.setAttribute('aria-checked',String(row===selected))
  button.dataset.weather=mode
  button.title='Weather (V) · '+selected.textContent
  button.setAttribute('aria-label','Weather, '+selected.textContent)
 }
 function toggle(open,restore=true){
  menu.hidden=!open
  button.setAttribute('aria-expanded',String(open))
  if(open)menu.querySelector('[aria-checked=true]').focus()
  else if(restore)button.focus({preventScroll:true})
  selectSound(open?'win_open':'select')
 }
 const rows=choices.map(([key,label])=>{
  const row=document.createElement('button')
  row.dataset.weather=key
  const sprite=document.createElement('span')
  sprite.setAttribute('aria-hidden','true')
  row.append(sprite,label)
  row.setAttribute('role','menuitemradio')
  row.tabIndex=-1
  row.onpointermove=e=>{
   if(e.pointerType==='mouse'&&document.activeElement!==row)row.focus({preventScroll:true})
  }
  row.onclick=()=>{
   if(mode!==key){mode=key;epoch=time;sync()}
   toggle(false)
   redraw()
  }
  menu.append(row)
  return row
 })
 button.onclick=()=>toggle(menu.hidden)
 for(const evt of ['pointerdown','pointermove','pointerup','wheel','click'])panel.addEventListener(evt,e=>e.stopPropagation())
 const dismiss=e=>{if(!menu.hidden&&!panel.contains(e.target))toggle(false,false)}
 document.addEventListener('pointerdown',dismiss,true)
 document.addEventListener('focusin',dismiss)
 bindKeys(menu,(e,k)=>{
  if(menu.hidden)return
  const i=rows.indexOf(e.target)
  if(['b','escape','v'].includes(k)){if(!e.repeat)toggle(false)}
  else if(['arrowdown','arrowup','home','end'].includes(k)){
   const next=k==='home'?0:k==='end'?rows.length-1:mod(i+(k==='arrowdown'?1:-1),rows.length)
   rows[next].focus()
   selectSound()
  }else if(k==='a'){if(!e.repeat)rows[i]?.click()}
  else return
  e.preventDefault();e.stopPropagation()
 })
 sync()
 const audio=weatherAudio()
 const cache={}
 fetch('/interface/weather.json').then(r=>r.json()).then(async pack=>{
  await Promise.all(Object.entries(pack.sprites).map(async ([name,url])=>{
   const img=new Image()
   img.src=url;await img.decode();cache[name]=img
  }))
  pack.colors=pack.drought.map(s=>new Uint16Array(bytes(s).buffer))
  data=pack
  for(const row of rows){
   row.firstElementChild.style.backgroundImage='url("'+pack.icons[row.dataset.weather]+'")'
  }
  audio.load(pack.sounds)
  redraw()
 }).catch(err=>{button.title='Weather assets unavailable.';console.error(err)})
 const sky=document.createElement('canvas')
 sky.id='weather-fx'
 sky.style.cssText='position:absolute;top:0;left:0;pointer-events:none;image-rendering:pixelated'
 scene.querySelector('#world').after(sky)
 const paint=weatherPainter(areas,views,cache,audio,sky)
 return {
  open:()=>toggle(menu.hidden),
  clear(){sky.hidden=true;audio.rain('')},
  draw(pen,camera,clock){
   time=clock
   if(!data)return false
   if(camera.storyTime!=null)return paint(pen,camera,data,'crisis',Math.floor(camera.storyTime/tick))
   const t=Math.floor((clock-epoch)/tick)
   return paint(pen,camera,data,mode,t)
  }
 }
}

function weatherAudio(){
 const volume=document.getElementById('volume')
 let ctx,bus,pack,current='',loop,wanted=''
 const clips={}
 function play(key,repeat){
  if(!pack||!ctx||!key)return
  if(!clips[key]){
   const [rate,encoded]=pack[key],samples=new Int16Array(bytes(encoded).buffer)
   const buf=ctx.createBuffer(1,samples.length,rate)
   buf.copyToChannel(Float32Array.from(samples,v=>v/32768),0)
   clips[key]=buf
  }
  const node=ctx.createBufferSource(),gain=ctx.createGain()
  node.buffer=clips[key]
  node.loop=repeat
  if(repeat){node.loopStart=pack[key][2];node.loopEnd=pack[key][3]}
  node.connect(gain).connect(bus)
  gain.gain.value=repeat?.32:.8
  node.start()
  return ()=>{gain.gain.setTargetAtTime(0,ctx.currentTime,.03);node.stop(ctx.currentTime+.15)}
 }
 function update(){
  if(!ctx||!pack)return
  bus.gain.setTargetAtTime(document.hidden?0:Number(volume.value)*.32,ctx.currentTime,.03)
  const next=document.hidden||!Number(volume.value)?'':wanted
  if(next===current)return
  loop?.();current=next;loop=play(next,true)
 }
 function unlock(e){
  if(!e.isTrusted||!window.AudioContext||ctx)return
  ctx=new AudioContext()
  bus=ctx.createGain();bus.gain.value=0;bus.connect(ctx.destination)
  ctx.resume().catch(()=>{})
  update()
  document.removeEventListener('pointerdown',unlock,true)
  document.removeEventListener('keydown',unlock,true)
 }
 document.addEventListener('pointerdown',unlock,true)
 document.addEventListener('keydown',unlock,true)
 document.addEventListener('visibilitychange',update)
 volume.addEventListener('input',update)
 return {load(p){pack=p;update()},rain(key){if(key!==wanted){wanted=key;update()}},thunder(){if(current)play(Math.random()<.5?'thunder':'thunder2',false)}}
}

// Regional weather is a continuous field on the atlas. Build masks only
// when the camera or the weather stage changes, not for each sprite frame.
function weatherPainter(areas,views,images,audio,sky){
 const out=sky.getContext('2d')
 const solar=document.createElement('canvas'),cpu=solar.getContext('2d',{willReadFrequently:true})
 const patterns=new Map()
 let solarStage=-1
 const layer=document.createElement('canvas'),p=layer.getContext('2d')
 const buffer=document.createElement('canvas'),mask=buffer.getContext('2d')
 const all=new Map(areas.map(a=>[a.file,a]))
 const drops=[]
 let lastDay=-1,day=0
 let signature='',zones=[],lastBolt=-1,flashEnd=0,thunderAt=Infinity,previous=-1
 const outdoors=(data,detail)=>!detail||['ROUTE','TOWN','CITY','OCEAN_ROUTE'].includes(data.climate[detail.file]?.[1])
 function regional(data,mode,detail,filled,stage,day){
  const regions=new Map()
  function add(name,type,left=0,top=0,right=Infinity,bottom=Infinity){
   const a=all.get(name)
   if(!a||!type||type==='SUNNY'||type==='NONE')return
   if(detail&&detail!==a)return
   const box=filled&&!detail&&views.get(a)||a
   right=Math.min(right,box.w/16);bottom=Math.min(bottom,box.h/16)
   const rect=[box.x+left*16,box.y+top*16,(right-left)*16,(bottom-top)*16]
   if(!regions.has(type))regions.set(type,[])
   regions.get(type).push(rect)
  }
  const crisis=mode==='crisis'
  const outside=outdoors(data,detail)
  if(!['regional','crisis'].includes(mode)&&outside){
   regions.set(({rain:'RAIN',drought:'DROUGHT'})[mode],[])
   return regions
  }
  if(detail&&!outside){
   const type=data.climate[detail.file]?.[0]
   if(type&&type!=='NONE'&&type!=='SUNNY')regions.set(type,[])
   return regions
  }
  // CheckSetSandstorm, CheckSetAshWeather and Route120_EventScript_SetWeather.
  add('Route111','SANDSTORM',8,34,Infinity,73)
  add('Route111','SANDSTORM',0,73,Infinity,108)
  add('Route113','VOLCANIC_ASH',19,0,85)
  add('Route120','RAIN',0,15,8,61)
  add('Route120','RAIN',20,15,Infinity,61)
  add('Route120','SUNNY_CLOUDS',0,61)
  add('Route119',data.cycles.Route119[day],0,13,Infinity,134)
  add('Route123',data.cycles.Route123[day],19,0,94)
  for(const name of ['MtChimney-Peak','MtPyre-Peak(2)','PetalburgWoods']){
   if(filled||detail)add(name,data.climate[name]?.[0])
  }
  if(crisis)for(const name of data.crisis){
   if(!detail&&!filled&&['SkyPillar(Exterior)','SootopolisCity'].includes(name))continue
   add(name,stage?'DROUGHT':'DOWNPOUR')
  }
  return regions
 }
 function build(camera,data,mode,stage,day,scale){
  const {x,y,z,detail,filled,W,H}=camera
  const w=Math.ceil(W/scale),h=Math.ceil(H/scale)
  if(layer.width!==w||layer.height!==h){layer.width=w;layer.height=h}
  if(sky.width!==w||sky.height!==h){sky.width=w;sky.height=h}
  sky.style.width=w*scale+'px';sky.style.height=h*scale+'px'
  solarStage=-1
  p.imageSmoothingEnabled=false
  zones=[]
  for(const [type,boxes] of regional(data,mode,detail,filled,stage,day)){
   const rects=boxes.map(([u,v,r,b])=>[(x+u*z)/scale,(y+v*z)/scale,r*z/scale,b*z/scale])
     .filter(([u,v,r,b])=>u<w&&v<h&&u+r>0&&v+b>0)
   if(boxes.length&&!rects.length)continue
   const zone={type,center:!boxes.length,left:0,top:0,right:w,bottom:h}
   if(rects.length){
    const matte=document.createElement('canvas')
    // Pad the blur beyond the viewport so storms don't fade at screen edges.
    const pad=36
    matte.width=buffer.width=Math.ceil(w/3)+2*pad;matte.height=buffer.height=Math.ceil(h/3)+2*pad
    const m=matte.getContext('2d')
    for(const [u,v,r,b] of rects){
     if(u<=w/2&&v<=h/2&&u+r>w/2&&v+b>h/2)zone.center=true
     mask.fillRect(pad+Math.floor(u/3),pad+Math.floor(v/3),Math.ceil(r/3)+1,Math.ceil(b/3)+1)
    }
    const blur=Math.max(1,Math.min(12,14*z/scale)),margin=Math.ceil(9*blur)+9
    // Include the feathered edges when cropping each regional effect.
    zone.left=Math.max(0,Math.floor(Math.min(...rects.map(r=>r[0])))-margin)
    zone.top=Math.max(0,Math.floor(Math.min(...rects.map(r=>r[1])))-margin)
    zone.right=Math.min(w,Math.ceil(Math.max(...rects.map(r=>r[0]+r[2])))+margin)
    zone.bottom=Math.min(h,Math.ceil(Math.max(...rects.map(r=>r[1]+r[3])))+margin)
    m.filter='blur('+blur+'px)'
    m.drawImage(buffer,0,0)
    zone.matte=matte
   }
   zones.push(zone)
  }
 }
 function tile(name,offsetX,offsetY,sy=0){
  const key=name+':'+sy
  if(!patterns.has(key)){
   const tile=document.createElement('canvas')
   tile.width=tile.height=64
   tile.getContext('2d').drawImage(images[name],0,sy,64,64,0,0,64,64)
   patterns.set(key,p.createPattern(tile,'repeat'))
  }
  const dx=mod(Math.floor(offsetX),64),dy=mod(Math.floor(offsetY),64)
  p.save()
  p.translate(dx,dy)
  p.fillStyle=patterns.get(key)
  p.fillRect(-dx,-dy,layer.width,layer.height)
  p.restore()
 }
 function rain(kind,t,left,top,right,bottom){
  const heavy=kind==='DOWNPOUR',count=heavy?24:kind==='RAIN'?10:16
  const fall=heavy?12:18,period=fall+(heavy?10:7),speed=heavy?10:6.5
  let i=0
  for(let y=-160;y<layer.height+160;y+=160)for(let x=-240;x<layer.width;x+=240){
   for(let k=0;k<count;k++,i++){
    const age=t+i*9,cycle=Math.floor(age/period),pos=age%period
    // field_weather_effect.c uses the top 15 bits of ISO_RANDOMIZE2.
    let d=drops[i]
    if(!d||d.cycle>cycle||cycle-d.cycle>32)d=drops[i]={cycle:cycle-1,seed:i*145}
    while(d.cycle<cycle){
     d.seed=(((Math.imul(d.seed||361,1103515245)+12345)>>>16)&32767)%600
     d.cycle++
    }
    const rem=Math.max(0,fall-pos-1)
    const u=x+(d.seed%30)*8+Math.floor(rem*speed)-8,v=y+Math.floor(d.seed/30)*8-rem*speed*2-16
    if(u>=right||v>=bottom||u<left-16||v<top-32)continue
    const ageSplash=pos-fall
    const frame=pos<fall?0:ageSplash<3?1:heavy?(ageSplash<6?2:3):(ageSplash<5?4:5)
    p.drawImage(images.rain,0,frame*32,16,32,u,v,16,32)
   }
  }
 }
 function sunlight(source,t,data,changed){
  const idx=(60+Math.max(0,t-36)*3)&127
  const stage=t<36?Math.floor(t/6):2+((Math.floor(Math.sin(idx*Math.PI/128)*256)-1)>>6)
  if(!changed&&stage===solarStage){p.drawImage(solar,0,0);return}
  solarStage=stage
  if(solar.width!==layer.width||solar.height!==layer.height){
   solar.width=layer.width;solar.height=layer.height
   cpu.imageSmoothingEnabled=false
  }
  const lut=data.colors[stage]
  cpu.globalCompositeOperation='copy'
  cpu.drawImage(source,0,0,layer.width,layer.height)
  const pixels=cpu.getImageData(0,0,layer.width,layer.height),rgb=pixels.data
  for(let j=0;j<rgb.length;j+=4){
   const c=lut[(rgb[j]>>4)|(rgb[j+1]&240)|((rgb[j+2]&240)<<4)]
   rgb[j]=(c&31)*255/31;rgb[j+1]=((c>>5)&31)*255/31;rgb[j+2]=((c>>10)&31)*255/31
  }
  cpu.putImageData(pixels,0,0)
  p.drawImage(solar,0,0)
 }
 const sand=[0]
 for(let i=0;i<384;i++)sand.push(sand[i]+Math.floor(256*Math.sin((32+Math.floor(i/6))*Math.PI/128)))
 function bubbles(t){
  const delays=[40,90,60,90,2,60,40,30],coords=[[120,160],[376,160],[40,140],[296,140],[180,130],[436,130],[60,160],[436,160],[220,180],[476,180],[10,90],[266,90],[256,160]]
  for(let n=Math.max(0,Math.floor(t/420)-1)*8,start=n/8*420;start<=t;n++){
   const age=t-start
   if(age<120){
    const [u,v]=coords[n%13],frame=age%32>=16?8:0
    for(let i=0;i<layer.width;i+=480)for(let j=0;j<layer.height;j+=320)
     p.drawImage(images.bubble,0,frame,8,8,i+u+5-Math.abs(5-Math.floor(age/5)%10),v+j-age*3,8,8)
   }
   start+=1+delays[(n+1)%8]
  }
 }
 return (pen,camera,data,mode,t)=>{
  const {W,H,x,y,z,detail,filled}=camera
  const scale=Math.max(z<.22?3:1,Math.round(z),Math.ceil(W/1100),Math.ceil(H/820))
  const stage=crisisPhase(t)
  const now=new Date()
  if(now.getDate()!==lastDay){
   lastDay=now.getDate()
   day=mod(Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),lastDay)/86400000),4)
  }
  const key=[W,H,x,y,z,detail?.file,filled,mode,mode==='crisis'?stage:0,day].join(':')
  if(key===signature&&!sky.hidden&&previous===t&&!zones.some(a=>a.type==='DROUGHT'))
   return zones.some(a=>a.type!=='SHADE')
  if(key!==signature){
   signature=key;build(camera,data,mode,stage,day,scale)
  }
  let sound='',storm=false
  for(const {type,center} of zones){
   if(center&&(z>=.25||!['regional','crisis'].includes(mode)))sound=({RAIN:'rain',RAIN_THUNDERSTORM:'thunderstorm',DOWNPOUR:'downpour'})[type]||sound
   if(type==='RAIN_THUNDERSTORM'||type==='DOWNPOUR'||mode==='rain'&&type==='RAIN')storm=true
  }
  audio.rain(sound)
  if(!storm||previous>t){lastBolt=-1;flashEnd=0;thunderAt=Infinity}
  previous=t
  if(storm&&motionOK()){
   if(lastBolt<0)lastBolt=t+(mode==='rain'?360+Math.floor(Math.random()*360):90)
   if(t>=lastBolt){
    flashEnd=t+6+Math.floor(Math.random()*3)
    thunderAt=t+1+Math.floor(Math.random()*20)
    lastBolt=t+360+Math.floor(Math.random()*360)
   }
   if(t>=thunderAt){audio.thunder();thunderAt=Infinity}
  }
  sky.hidden=!zones.length
  if(!zones.length)return false
  out.clearRect(0,0,sky.width,sky.height)
  out.globalAlpha=Math.min(1,.22+z*2)
  for(const {type,matte,left,top,right,bottom} of zones){
   const w=right-left,h=bottom-top
   p.save()
   p.beginPath();p.rect(left,top,w,h);p.clip()
   p.clearRect(left,top,w,h)
   const u=x/scale,v=y/scale
   if(type==='DROUGHT')sunlight(pen.canvas,mode==='crisis'?t%601:t,data,camera.worldChanged)
   else if(type==='SANDSTORM'){
    const offset=(Math.floor(t/384)*sand[384]+sand[t%384])/256
    tile('sandstorm',u-offset*4,v-offset)
   }else if(type==='VOLCANIC_ASH')tile('ash',u,v+t/6,Math.floor(t/60)%2*64)
   else if(type==='FOG_HORIZONTAL'||type==='UNDERWATER_BUBBLES'){
    p.globalAlpha=type==='FOG_HORIZONTAL'?.55:.25
    tile('fog_horizontal',u-t/4,v)
    p.globalAlpha=1
    if(type==='UNDERWATER_BUBBLES')bubbles(t)
   }else if(type==='SUNNY_CLOUDS'){
    p.globalAlpha=.75
    for(const [a,b] of [[0,66],[5,73],[10,78]]){
     const route=all.get('Route120')
     p.drawImage(images.cloud,Math.round((x+(route.x+a*16)*z)/scale-mod(t/2,640)),Math.round((y+(route.y+b*16)*z)/scale),64,64)
    }
    p.globalAlpha=1
   }else{
    p.fillStyle=storm&&type!=='SHADE'&&t<flashEnd&&motionOK()?'rgba(255,255,255,.48)':'rgba(0,0,0,.1875)'
    p.fillRect(0,0,layer.width,layer.height)
    if(type!=='SHADE')rain(type,t,left,top,right,bottom)
   }
   if(matte){
    p.globalCompositeOperation='destination-in'
    p.drawImage(matte,36,36,layer.width/3,layer.height/3,0,0,layer.width,layer.height)
    p.globalCompositeOperation='source-over'
   }
   p.restore()
   out.drawImage(layer,left,top,w,h,left,top,w,h)
  }
  return zones.some(a=>a.type!=='SHADE')
 }
}
