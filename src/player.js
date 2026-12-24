import {directorySlider,selectSound,bindKeys,placeLabel} from '/emerald.js'

const $ = s => document.querySelector(s)
const [tracks,world,covers]=await Promise.all([
  fetch('/tracks').then(r=>r.json()),
  fetch('/world').then(r=>r.json()).catch(()=>null),
  fetch('/interface/covers.json').then(r=>r.json())
])
const maps=world?[...world.areas,...world.extra].filter(a=>!a.sourceOnly):[]
const seek = $('#seek'), volume = $('#volume'), play = $('#play')
const rate = 44100
let ctx, master, current, chosen, pending=false, offset = 0, token = 0
const filter=$("#filter"), search=$("#search")
const buffers = new Map()
function load(t) {
  if (!buffers.has(t)) buffers.set(t, (async () => {
    const res = await fetch('/'+t.id+'.flac')
    if (!res.ok) throw Error()
    const b = await ctx.decodeAudioData(await res.arrayBuffer())
    if (b.sampleRate !== rate || b.numberOfChannels !== 2) throw Error()
    // Blend the tail into the matching passage just before the return frame.
    if(t.period) for(let c=0;c<2;c++){
      const x=b.getChannelData(c)
      for(let j=1;j<=1764;j++){
        const i=t.start+t.period-j
        x[i]+=(x[i-t.period]-x[i])*(1+Math.cos(Math.PI*(j-1)/1763))/2
      }
    }
    return b
  })())
  while(buffers.size>4)buffers.delete(buffers.keys().next().value)
  return buffers.get(t)
}
function fade(seconds){
  if (!current) return
  const {gain,source}=current, now=ctx.currentTime
  const level=gain.gain
  if(level.cancelAndHoldAtTime)level.cancelAndHoldAtTime(now)
  else{
    const value=level.value
    level.cancelScheduledValues(now)
    level.setValueAtTime(value,now)
  }
  gain.gain.linearRampToValueAtTime(0,now+seconds)
  source.stop(now+seconds)
  current=null
}
function position(){
  if(!current || current.t!==chosen) return offset
  const elapsed=ctx.currentTime-current.origin
  if(!chosen.period)return elapsed
  const wraps=Math.max(0,Math.floor((elapsed-chosen.start/rate)/(chosen.period/rate)))
  return elapsed-wraps*chosen.period/rate
}
async function start(at=0){
  const n=++token,t=chosen
  offset=at
  pending=true
  setPlaying(true)
  $('#status').textContent='Loading…'
  try{
    if(!ctx){
      ctx=new AudioContext({sampleRate:rate})
      master=ctx.createGain()
      master.gain.value=+volume.value
      master.connect(ctx.destination)
      analyser=ctx.createAnalyser()
      analyser.fftSize=1024
      analyser.minDecibels=-85
      analyser.smoothingTimeConstant=.55
      master.connect(analyser)
    }
    await ctx.resume()
    if(n!==token)return
    const buffer=await load(t)
    if(n!==token) return
    const source=ctx.createBufferSource(), gain=ctx.createGain()
    source.buffer=buffer
    source.loop=!!t.period
    if(!t.period)seek.max=buffer.duration
    source.onended=()=>{
      if(current?.source!==source)return
      current=null
      if(pending)return
      setPlaying(false)
      offset=0
    }
    source.loopStart=t.start/rate
    source.loopEnd=(t.start+t.period)/rate
    source.connect(gain).connect(master)
    const duration=current && current.t!==t ? Math.min(.65,buffer.duration/5) : .015
    fade(duration)
    const now=ctx.currentTime
    gain.gain.setValueAtTime(0,now)
    gain.gain.linearRampToValueAtTime(1,now+duration)
    source.start(now,at)
    current={source,gain,t,origin:now-at}
    setPlaying(true)
    notifyMap('playing')
    $('#status').textContent=''
  }catch(e){
    buffers.delete(t)
    if(n!==token)return
    fade(.02)
    setPlaying(false)
    $('#status').textContent='Could not play this FLAC. Check the local cache and retry in Chrome.'
    console.error(e)
  }finally{if(n===token)pending=false}
}
function select(t){
  chosen=t
  offset=0
  $('h2').textContent=t.title
  $('#id').textContent='Disc '+t.id.replace('-', '   Track ')
  $('#artist').textContent=t.artist
  seek.max=t.period?(t.start+t.period)/rate:t.duration
  $('#meta').textContent=({
    Pilot:'Pilot loop checked by ear.',
    Calibrated:'Measured loop. Test the join three seconds before it repeats.',
    Review:t.period?'Needs a listen. This estimated join may have a timing or tone change.':'No reliable repeat found. Plays once.',
    Bonus:'Bonus arrangement plays once in full.',
    'One-shot':'No loop marker. Plays once in full.'
  })[t.status]
  $('#bounds').textContent=t.period?'Loop '+(t.start/rate).toFixed(3)+' → '+Number(seek.max).toFixed(3)+' s':t.duration.toFixed(2)+' s'
  tracks.forEach(x=>{
    x.button.setAttribute('aria-pressed',x===t)
    x.button.classList.toggle('cursor',x===t)
  })
  showMap(t)
}
tracks.forEach(t=>{
  const button=document.createElement('button')
  button.innerHTML='<span>'+t.id+'</span><div><b>'+t.title+'</b><em>'+t.artist+'</em></div>'
  button.onclick=()=>{
    if(t===chosen && current?.t===t)return
    select(t)
    start()
  }
  $('nav').append(button)
  t.button=button
})
directorySlider($('nav'),'Track list position')
function pause(){
  token++
  if(!pending)offset=position()
  pending=false
  fade(.02)
  setPlaying(false)
  $('#status').textContent=''
}
play.onclick=()=>pending||current?pause():start(offset)
let moving=false
seek.oninput=()=>moving=true
seek.onchange=()=>{
  moving=false
  offset=Math.min(+seek.value,+seek.max-.001)
  if(current||pending)start(offset)
}
volume.oninput=()=>master?.gain.setTargetAtTime(+volume.value,ctx.currentTime,.01)
function clock(seconds){
  return Math.floor(seconds/60)+':'+String(Math.floor(seconds)%60).padStart(2,'0')
}
function setPlaying(on){
  $('.disc-tray').classList.toggle('is-playing',on)
  play.setAttribute('aria-label',on?'Pause':'Play')
  $('#verb').textContent=on?'Pause':'Play'
  drawMeter(performance.now())
}
function frame(){
  if(!moving){seek.value=position();window.updateMeter?.(seek)}
  const n=Math.floor(+seek.value)
  const time=clock(n)
  const end=clock(+seek.max)
  if($('#duration').textContent!==end)$('#duration').textContent=end
  if($('#now').textContent!==time)$('#now').textContent=time
  requestAnimationFrame(frame)
}
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
const meter=$('#spectrum').getContext('2d')
let analyser,meterFrame,lastMeter=-Infinity
const levels=new Uint8Array(512)
const bandAverage=new Float32Array(levels.length)
new ResizeObserver(([entry])=>{
 const {width,height}=entry.contentRect
 bandAverage.fill(0)
 meter.canvas.width=Math.round(width)
 meter.canvas.height=Math.round(height)
 lastMeter=-Infinity
 drawMeter(performance.now())
}).observe(meter.canvas)
function drawMeter(now){
 cancelAnimationFrame(meterFrame)
 const live=!!current&&current.t===chosen
 if(live)meterFrame=requestAnimationFrame(drawMeter)
 if(live&&now-lastMeter<(reducedMotion.matches?1000:65))return
 lastMeter=now
 const motion=live&&!reducedMotion.matches
 // Each band is a tower of whole square pixels, with equal gaps on both axes.
 const {width,height}=meter.canvas
 meter.clearRect(0,0,width,height)
 const size=width>=96?6:width>=60?4:3
 const gap=size===6?2:1,step=size+gap
 const columns=Math.floor((width+gap)/step),rows=Math.floor((height+gap)/step)
 const left=Math.floor((width-columns*step+gap)/2)
 const bottom=Math.floor((height+rows*step-gap)/2)
 if(motion)analyser.getByteFrequencyData(levels)
 meter.fillStyle='#c6ef9c'
 let lo=1
 for(let col=0;col<columns;col++){
  const hi=Math.max(lo+1,Math.round(2**(8*(col+1)/columns)))
  let peak=0
  if(motion)for(let k=lo;k<hi;k++)peak=Math.max(peak,levels[k])
  lo=hi
  // Emphasize changes against each band's recent level so sustained
  // bass doesn't pin the low towers and softer notes still register.
  const baseline=bandAverage[col]||peak
  bandAverage[col]=peak?baseline+.12*(peak-baseline):0
  const strength=(peak+.75*(peak-baseline))/255
  const blocks=Math.max(1,Math.min(rows,Math.round(rows*strength)))
  for(let row=0;row<blocks;row++){
   meter.fillRect(left+col*step,bottom-size-row*step,size,size)
  }
 }
}
drawMeter(0)
const atlas='http://127.0.0.1:8767/'
const scene=$('#scene'), cover=$('#scene canvas')
const sheet=new Image(), ocean=new Image()
sheet.src='/interface/covers.png'
ocean.src='/interface/ocean.png'
const assets=Promise.all([sheet.decode(),ocean.decode()])
const focus={LittlerootTown:[.5,.31],Route111:[.5,.45],Route119:[.5,.37]}
let artwork
function paintCover(){
  if(!artwork)return
  const {map,place,sprites,plate}=artwork
  const scale=window.devicePixelRatio||1
  const w=cover.width=Math.round(scene.clientWidth*scale)
  const h=cover.height=Math.round(scene.clientHeight*scale)
  if(!w||!h)return
  const ctx=cover.getContext('2d')
  ctx.imageSmoothingEnabled=false
  // Small rooms keep a tiled surround rather than magnifying a handful of tiles.
  const tile=Math.max(1,Math.round(scale*2))
  ctx.save()
  ctx.scale(tile,tile)
  ctx.fillStyle=ctx.createPattern(ocean,'repeat')
  ctx.fillRect(0,0,w/tile,h/tile)
  ctx.restore()
  if(plate){
    ctx.drawImage(sheet,...plate,0,0,w,h)
  }else if(map){
    ctx.fillStyle='rgba(16,45,54,.85)'
    ctx.fillRect(0,0,w,h)
    const [fx,fy]=focus[place]||[.5,.5]
    // Do not jump to a tighter crop when the viewport is just over a pixel multiple.
    const zoom=Math.max(1,Math.min(3*scale,Math.max(w/map.width,h/map.height,w/(600*scale))))
    const x=Math.round((w-map.width*zoom)*fx),y=Math.round((h-map.height*zoom)*fy)
    if(x>0){
      ctx.fillStyle='#638c84'
      ctx.fillRect(x-tile,0,map.width*zoom+2*tile,h)
    }
    ctx.drawImage(map,x,y,map.width*zoom,map.height*zoom)
  }
  if(!sprites.length)return
  ctx.fillStyle=plate?'rgba(16,41,65,.18)':'rgba(16,41,65,.48)'
  ctx.fillRect(0,0,w,h)
  const spacing=Math.min(w*.34,w*.94/sprites.length)
  sprites.forEach(([sx,sy,sw,sh],i)=>{
    const results=chosen.id==='2-35'
    const limit=Math.min(h*(results ? .6:.70)/sh,spacing*.91/sw,(Math.max(sw,sh)<=32?5:3)*scale)
    const z=limit<1?limit:Math.floor(limit)
    const x=Math.round(w/2+(i-(sprites.length-1)/2)*spacing-sw*z/2)
    ctx.drawImage(sheet,sx,sy,sw,sh,x,Math.round(h*(results ? .61:.5)-sh*z/2),sw*z,sh*z)
  })
}
new ResizeObserver(paintCover).observe(scene)
window.addEventListener('resize',paintCover)
async function showMap(t){
  const [place,sprites,plate]=covers[t.id]
  const file=place==='SkyPillar_Top'?'SkyPillar(Exterior)':place
  const location=maps.find(a=>a.file===file)
  if(location)scene.href=atlas+'#'+encodeURIComponent(file)
  else scene.removeAttribute('href')
  scene.title=location?'Open '+placeLabel(location.name)+' on the map':t.title
  cover.setAttribute('aria-label',scene.title)
  artwork=null
  cover.hidden=true
  try{
    const map=plate||place==='-'?null:new Image()
    if(map)map.src='/maps/'+encodeURIComponent(place)+'.png'
    await Promise.all([assets,map?.decode()])
    if(chosen!==t)return
    artwork={map,place,sprites,plate}
    cover.hidden=false
    paintCover()
  }catch{
    if(chosen===t)$('#status').textContent='Library artwork unavailable.'
  }
}

function norm(s){return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')}
function update(){
  let count=0
  for(const t of tracks){
    const value=filter.value
    const ok=value==='All tracks'||value===t.status||(value==='Loops'&&t.period)||value==='Disc '+t.id[0]
    t.button.hidden=!(ok&&norm([t.id,t.title,t.artist,t.locations].join(' ')).includes(norm(search.value)))
    if(!t.button.hidden)count++
  }
  $('#empty').hidden=count>0
  $('#total').textContent=count+' / '+tracks.length
  $('nav').scrollTop=0
  $('#next').disabled=$('#back').disabled=!count
}
function adjacent(step){
  const list=tracks.filter(t=>!t.button.hidden)
  if(!list.length)return
  const i=list.indexOf(chosen)
  const base=i<0?(step>0?-1:0):i
  return list[(base+step+list.length)%list.length]
}
function jump(step){
  const t=adjacent(step)
  if(!t)return
  t.button.scrollIntoView({block:'nearest'})
  select(t)
  start()
}
$('#next').onclick=()=>jump(1)
$('#back').onclick=()=>jump(-1)
filter.onchange=search.oninput=update
$('#locate').onclick=()=>{
  search.value=''
  filter.selectedIndex=0
  update()
  chosen.button.scrollIntoView({block:'nearest'})
}
update()
select(tracks[4])
// Keep the initial selection visible without scrolling the whole page on mobile.
document.fonts.ready.then(()=>{
  const list=$('nav'),item=chosen.button
  if(item.offsetTop+item.offsetHeight>list.clientHeight)
    list.scrollTop=item.offsetTop-(list.clientHeight-item.offsetHeight)/2
})
frame()

// Shared menu pass
const embedded=parent!==window&&location.hash==='#embedded'
const originMap=new URL(atlas,location.href).origin
function notifyMap(action,extra={}){
 if(embedded)parent.postMessage({action,...extra},originMap)
}
document.body.classList.add('library')
document.body.classList.toggle('embedded',embedded)
function exitMusic(){
 if(embedded)notifyMap('back')
 else location.assign(atlas)
}
$('#music-back').onclick=exitMusic
if(embedded){
 let initial=true
 window.addEventListener('message',e=>{
  if(e.source!==parent||e.origin!==originMap)return
  if(e.data?.action==='stop')pause()
  if(e.data?.action==='open'){
   volume.value=e.data.volume
   window.updateMeter?.(volume)
   volume.oninput()
   if(initial){
    initial=false
    const t=tracks.find(t=>t.id===e.data.key)
    if(t)select(t)
   }
   const target=chosen.button.hidden?search:chosen.button
   target.focus()
  }
 })
 document.addEventListener('click',e=>{
  const link=e.target.closest('a[href]')
  if(link&&link.hash){e.preventDefault();notifyMap('location',{file:decodeURIComponent(link.hash.slice(1))})}
 })
 volume.addEventListener('input',()=>notifyMap('volume',{volume:+volume.value}))
}
bindKeys(document,(e,k)=>{
 if(k==='escape'||(k==='b'&&!e.target.matches('input[type=search],select'))){
  e.preventDefault()
  if(e.target===search){search.value='';update();$('#locate').focus()}
  else exitMusic()
  return
 }
 if(e.target.matches('input,select'))return
 const control=({l:$('#back'),a:e.target.closest('nav button[aria-pressed=false]')||play,r:$('#next')})[k]
 if(control){e.preventDefault();if(!e.repeat)control.click();return}
 if(k==='s'||k==='select'){e.preventDefault();search.focus();return}
 if(k==='arrowup'||k==='arrowdown'){
  const items=[...document.querySelectorAll('nav button:not([hidden])')].filter(el=>el.offsetWidth)
  if(!items.length)return
  e.preventDefault()
  const idx=items.indexOf(document.activeElement)
  const next=items[idx<0?0:Math.max(0,Math.min(items.length-1,idx+(k==='arrowdown'?1:-1)))]
  if(next!==document.activeElement)selectSound('dex_scroll')
  next.focus()
 }
})
