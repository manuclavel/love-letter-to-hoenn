import {placeLabel} from '/emerald.js'

const $ = s => document.querySelector(s)
const [tracks,world]=await Promise.all([
  fetch('/tracks').then(r=>r.json()),
  fetch('/world').then(r=>r.json()).catch(()=>null)
])
const maps=world?[...world.areas,...world.extra].filter(a=>!a.sourceOnly):[]
const seek = $('#seek'), volume = $('#volume'), play = $('#play')
const rate = 44100
let ctx, master, current, chosen, offset = 0, token = 0, cycles = 0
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
  gain.gain.cancelAndHoldAtTime(now)
  gain.gain.linearRampToValueAtTime(0,now+seconds)
  source.stop(now+seconds)
  current=null
}
function position(){
  if(!current || current.t!==chosen) return offset
  const elapsed=ctx.currentTime-current.origin
  if(!chosen.period)return elapsed
  const wraps=Math.max(0,Math.floor((elapsed-chosen.start/rate)/(chosen.period/rate)))
  cycles=current.base+wraps
  return elapsed-wraps*chosen.period/rate
}
async function start(at=0,reset=true){
  const n=++token,t=chosen
  if(reset) cycles=0
  offset=at
  $('#status').textContent='Loading…'
  try{
    if(!ctx){
      ctx=new AudioContext({sampleRate:rate})
      master=ctx.createGain()
      master.gain.value=+volume.value
      master.connect(ctx.destination)
    }
    await ctx.resume()
    const buffer=await load(t)
    if(n!==token) return
    const source=ctx.createBufferSource(), gain=ctx.createGain()
    source.buffer=buffer
    source.loop=!!t.period
    if(!t.period)seek.max=buffer.duration
    source.onended=()=>{
      if(current?.source!==source)return
      current=null
      $('#play span').textContent='Play'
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
    current={source,gain,t,origin:now-at,base:reset?0:cycles}
    $('#play span').textContent='Pause'
    $('#status').textContent=''
  }catch(e){
    buffers.delete(t)
    if(n!==token)return
    fade(.02)
    $('#play span').textContent='Play'
    $('#status').textContent='Could not play this FLAC. Check the local cache and retry in Chrome.'
    console.error(e)
  }
}
function select(t){
  chosen=t
  offset=cycles=0
  $('h2').textContent=t.title
  $('#id').textContent=t.id
  $('#artist').textContent=t.artist
  seek.max=t.period?(t.start+t.period)/rate:t.duration
  $('#test').hidden=!t.period
  $('#meta').textContent=({
    Pilot:'Pilot loop checked by ear.',
    Calibrated:'Measured loop. Test the join three seconds before it repeats.',
    Review:t.period?'Needs a listen. This estimated join may have a timing or tone change.':'No reliable repeat found. Plays once.',
    Bonus:'Bonus arrangement plays once in full.',
    'One-shot':'No loop marker. Plays once in full.'
  })[t.status]
  const places=t.locations.split(' | ').filter(Boolean)
  $('#places').hidden=!places.length
  $('#places').open=false
  $('#places summary').textContent='Emerald locations ('+places.length+')'
  $('#places p').textContent=places.map(human).join(', ')
  $('#bounds').textContent=t.period?'Loop '+(t.start/rate).toFixed(3)+' → '+Number(seek.max).toFixed(3)+' s':t.duration.toFixed(2)+' s'
  tracks.forEach(x=>{
    x.button.setAttribute('aria-pressed',x===t)
    x.button.classList.toggle('cursor',x===t)
  })
  showMap(t)
}
tracks.forEach(t=>{
  const button=document.createElement('button')
  button.innerHTML='<span>'+t.id+'</span><div><b>'+t.title+'</b><em>'+t.artist+' ('+t.status+')</em></div>'
  button.onclick=()=>{
    if(t===chosen && current?.t===t)return
    select(t)
    start()
  }
  $('nav').append(button)
  t.button=button
})
play.onclick=()=>{
  if(!current)return start(offset,false)
  token++
  offset=position()
  fade(.02)
  $('#play span').textContent='Play'
  $('#status').textContent=''
}
$('#test').onclick=()=>start(+seek.max-3)
$('#restart').onclick=()=>start()
let moving=false
seek.oninput=()=>moving=true
seek.onchange=()=>{
  moving=false
  offset=Math.min(+seek.value,+seek.max-.001)
  if(current)start(offset)
}
volume.oninput=()=>master?.gain.setTargetAtTime(+volume.value,ctx.currentTime,.01)
function frame(){
  if(!moving){seek.value=position();window.updateMeter?.(seek)}
  const n=Math.floor(+seek.value)
  const time=Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
  const count=chosen.period?'Loop '+cycles:'Once'
  if($('#now').textContent!==time)$('#now').textContent=time
  if($('#count').textContent!==count)$('#count').textContent=count
  requestAnimationFrame(frame)
}
// Use a real location only when it has a matching map. The regional
// overview is the cover for battles, short cues and unmapped themes.
const atlas='http://127.0.0.1:8767/'
const scene=$('#scene'), cover=$('#scene img')
const overview='/interface/region.png'
function showMap(t){
  const matches=maps.filter(a=>a.key===t.id)
  const map=matches.find(a=>norm(a.name)===norm(t.title))??matches[0]
  if(!map)return showOverview()
  scene.classList.remove('overview')
  scene.href=atlas+'#'+encodeURIComponent(map.file)
  cover.alt='Open '+placeLabel(map.name)+' on the map'
  cover.style.objectPosition=map.file==='LittlerootTown'?'50% 24%':'center'
  cover.onerror=showOverview
  cover.src='/maps/'+encodeURIComponent(map.file)+'.png'
}
function showOverview(){
  scene.classList.add('overview')
  scene.href=atlas
  cover.alt='Open the Hoenn map'
  cover.style.objectPosition='center'
  cover.onerror=null
  cover.src=overview
}
function human(s){return s.replaceAll('_',' ').replace(/([a-z])([A-Z0-9])/g,'$1 $2')}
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
function jump(step){
  const list=tracks.filter(t=>!t.button.hidden)
  const i=list.indexOf(chosen)
  const t=list[i<0?(step>0?0:list.length-1):(i+step+list.length)%list.length]
  t.button.scrollIntoView({block:'nearest'})
  select(t)
  start()
}
$('#next').onclick=()=>jump(1)
$('#back').onclick=()=>jump(-1)
document.addEventListener('keydown',e=>{
  if(e.repeat||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.defaultPrevented)return
  if(e.target.closest('input,select,textarea,[contenteditable],[role=listbox],[role=option]'))return
  const control=({l:$('#back'),a:play,r:$('#next')})[e.key.toLowerCase()]
  if(control){e.preventDefault();control.click()}
})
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
