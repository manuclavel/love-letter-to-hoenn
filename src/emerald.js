// Existing map and Pokédex data join a location and its subarea with a middle dot.
export const placeLabel=name=>name.replaceAll(' \u00b7 ', ', ')

// Keep native selects for forms, keyboard search and assistive technology.
// Pointer users get the same scrollable menu and arrow as the track list.
function updateMeter(input){
 const value=100*(+input.value-Number(input.min||0))/(Number(input.max||100)-Number(input.min||0))
 const level=(Number.isFinite(value)?value:0).toFixed(2)+'%'
 if(input.style.getPropertyValue('--level')!==level)input.style.setProperty('--level',level)
}
window.updateMeter=updateMeter
for(const input of document.querySelectorAll('input[type=range]')){
 updateMeter(input)
 input.addEventListener('input',()=>updateMeter(input))
}
let dropdown
function close(){
 if(!dropdown)return
 dropdown.owner.removeAttribute('aria-controls')
 dropdown.owner.removeAttribute('aria-expanded')
 dropdown.owner.removeAttribute('aria-activedescendant')
 dropdown.menu.remove()
 dropdown=null
}
function open(owner){
 if(dropdown?.owner===owner){close();return}
 close()
 owner.focus({preventScroll:true})
 const menu=document.createElement('div')
 menu.id='emerald-picker'
 menu.className='panel picker'
 menu.setAttribute('role','listbox')
 menu.setAttribute('aria-label',owner.getAttribute('aria-label'))
 owner.setAttribute('aria-controls',menu.id)
 owner.setAttribute('aria-expanded','true')
 const rows=[]
 let group,index
 function highlight(i,scroll){
  rows[index]?.classList.remove('cursor')
  index=i
  rows[i].classList.add('cursor')
  owner.setAttribute('aria-activedescendant',rows[i].id)
  if(scroll)menu.scrollTop=rows[i].offsetTop-(menu.clientHeight-rows[i].offsetHeight)/2
 }
 function select(i){
  if(owner.options[i].disabled)return
  close()
  owner.selectedIndex=i
  owner.dispatchEvent(new Event('input',{bubbles:true}))
  owner.dispatchEvent(new Event('change',{bubbles:true}))
 }
 for(const option of owner.options){
  const parent=option.parentElement
  if(parent!==owner&&parent!==group){
   const heading=document.createElement('strong')
   heading.textContent=parent.label
   menu.append(heading)
   group=parent
  }
  const i=option.index,row=document.createElement('div')
  row.id='choice-'+i
  row.setAttribute('role','option')
  row.setAttribute('aria-selected',option.selected)
  row.textContent=option.label
  row.onpointermove=e=>{if(e.pointerType==='mouse')highlight(i,false)}
  row.onclick=()=>select(i)
  rows.push(row)
  menu.append(row)
 }
 document.body.append(menu)
 const rect=owner.getBoundingClientRect()
 const above=rect.top>innerHeight-rect.bottom
 menu.style.minWidth=Math.min(innerWidth-16,Math.max(210,rect.width))+'px'
 menu.style.maxHeight=Math.min(innerHeight*.65,510,(above?rect.top:innerHeight-rect.bottom)-14)+'px'
 menu.style[above?'bottom':'top']=(above?innerHeight-rect.top:rect.bottom)+4+'px'
 menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-menu.offsetWidth-8))+'px'
 highlight(Math.max(owner.selectedIndex,0),true)
 dropdown={owner,menu,move:step=>highlight(Math.max(0,Math.min(index+step,rows.length-1)),true),choose:()=>select(index)}
}
document.addEventListener('pointerdown',e=>{
 const target=e.target
 if(target instanceof HTMLSelectElement&&!target.closest('dialog')&&target.options.length&&!target.disabled&&e.button===0){
  e.preventDefault()
  open(target)
 }else if(!dropdown?.menu.contains(target))close()
},true)
// Route one event to its nearest registered surface. Never fall through a
// modal to the map, even during loading or when a handler closes the modal.
// Only nested controls can explicitly return false to defer to the enclosing screen.
const handlers=new WeakMap()
export function bindKeys(surface,handle){
 handlers.set(surface,handle)
}
function pickerKey(e,key){
 const target=e.target
 if(!dropdown){
  if(!(target instanceof HTMLSelectElement)||target.closest('dialog')||!target.options.length||!['enter',' ','a'].includes(key))return false
  open(target)
 }else{
  const {owner,move,choose}=dropdown
  if(key==='escape'||key==='b')close()
  else if(['enter',' ','a'].includes(key))choose()
  else if(key==='arrowdown'||key==='arrowup')move(key==='arrowdown'?1:-1)
  else if(key==='home'||key==='end')move(key==='home'?-owner.length:owner.length)
  else{close();return key!=='tab'}
 }
 e.preventDefault()
 return true
}
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return
 const key=e.key.toLowerCase()
 const field=e.target.closest('input,textarea,select,[contenteditable]')
 if(e.repeat&&(!field||dropdown)&&['a','b','s','select','m','p','enter','escape',' '].includes(key)){
  e.preventDefault()
  return
 }
 if(pickerKey(e,key))return
 // Rebuilding a panel can detach the focused button. Chromium then
 // sends keys to body until focus is restored. Keep the dialog in charge.
 const modal=e.target.closest('dialog[open]')||document.querySelector('dialog:modal')
 const detachedFocus=modal&&!modal.contains(e.target)
 if(detachedFocus&&e.target!==document.body)return
 if(!field&&!e.shiftKey&&(key==='l'||key==='r')&&!modal?.classList.contains('in-round')){
  const host=modal||document.querySelector('header.titlebar')
  const historyButton=host?.querySelector('.atlas-history [aria-keyshortcuts="'+key.toUpperCase()+'"]')
  if(historyButton){
   e.preventDefault()
   if(!e.repeat&&!historyButton.disabled)historyButton.click()
   return
  }
 }
 if(detachedFocus){
  modal.focus({preventScroll:true})
  handlers.get(modal)?.(e,key)
  return
 }
 for(const surface of e.composedPath()){
  const handle=handlers.get(surface)
  if(handle&&handle(e,key)!==false)return
  if(surface===modal)return
 }
})

window.addEventListener('resize',close)
window.addEventListener('scroll',close)
window.addEventListener('blur',close)


// Keep view callbacks in this tab. The browser only needs an opaque entry ID.
// Updating a selection replaces the snapshot, so scrolling never fills history.
export const trail=(()=>{
 const entries=[],session=crypto.randomUUID()
 let index=-1,restoring=false,ignoreHash='',mapView
 const current=()=>entries[index]
 function paint(){
  for(const bar of document.querySelectorAll('.atlas-history')){
   bar.firstChild.disabled=restoring||index<1
   bar.lastChild.disabled=restoring||index>=entries.length-1
  }
 }
 function mount(host,before=null){
  if(host.querySelector('.atlas-history'))return
  const bar=document.createElement('nav')
  bar.className='atlas-history'
  bar.setAttribute('aria-label','View history')
  for(const [name,dir] of [['Go back',-1],['Go forward',1]]){
   const b=document.createElement('button')
   b.type='button'
   const key=dir<0?'L':'R'
   b.title=name+' ('+key+')'
   b.setAttribute('aria-keyshortcuts',key)
   b.setAttribute('aria-label',name)
   b.onclick=e=>{e.stopPropagation();history.go(dir)}
   bar.append(b)
  }
  host.insertBefore(bar,before)
  paint()
 }
 function record(kind,restore,{replace=false,url,external=false}={}){
  if(restoring||!mapView)return
  if(current()?.kind==='map'&&kind!=='map')current().restore=mapView()
  const same=(replace&&current()?.kind===kind)||(external&&history.state?.atlas===session&&history.state.index===index)
  if(!same){
   entries.splice(++index)
  }
  entries[index]={kind,restore}
  const state={atlas:session,index}
  if(!same||url&&url!==location.hash)
   history[same||external||index===0?'replaceState':'pushState'](state,'',url??location.href)
  paint()
 }
 function refreshMap(){if(!restoring&&current()?.kind==='map')current().restore=mapView()}
 function start(snapshot){
  mapView=snapshot
  record('map',mapView())
  addEventListener('popstate',async e=>{
   if(e.state?.atlas!==session||!entries[e.state.index])return
   index=e.state.index
   restoring=true
   paint()
   ignoreHash=location.href
   try{
    for(const d of document.querySelectorAll('dialog[open]'))d.close()
    await current().restore()
   }finally{restoring=false;paint()}
  })
 }
 function closed(kind){
  if(!restoring&&current()?.kind===kind&&!document.querySelector('dialog[open]'))
   record('map',mapView(),{url:location.pathname+location.search})
 }
 return {start,refreshMap,mount,record,closed,
  get kind(){return current()?.kind},
  get busy(){return restoring},
  get skipHash(){const skip=restoring||ignoreHash===location.href;ignoreHash='';return skip},
  back(){if(index>0){history.back();return true}return false}
 }
})()

// Shared menu pass. Keep audio lazy and independent of the map soundtrack.
let sound,pack,lastCue=-Infinity
const clips=new Map()
export function selectSound(cue='select',samples=null,options={}){
 if(document.body.classList.contains('library')){
  if(parent!==window)parent.postMessage({action:'cue'},new URL('http://127.0.0.1:8767/',location.href).origin)
  return
 }
 if(!samples&&performance.now()-lastCue<40)return
 lastCue=performance.now()
 const level=Number(document.getElementById('volume')?.value??.45)
 if(!level||!window.AudioContext)return
 sound??=new AudioContext()
 if(sound.state==='suspended')sound.resume().catch(()=>{})
 const source=samples?Promise.resolve(samples):(pack??=fetch('/berries/sounds.json').then(r=>r.json()).catch(err=>{pack=null;throw err}))
 if(!clips.has(cue))clips.set(cue,source.then(cues=>{
  const [rate,raw]=cues[cue]||cues.select
  const pcm=new Int16Array(Uint8Array.from(atob(raw),c=>c.charCodeAt(0)).buffer)
  const buffer=sound.createBuffer(1,pcm.length,rate)
  buffer.copyToChannel(Float32Array.from(pcm,v=>v/32768),0)
  return buffer
 }))
 clips.get(cue).then(buffer=>{
  if(options.signal?.aborted)return
  const node=sound.createBufferSource(),gain=sound.createGain()
  gain.gain.value=level*.24*(options.gain??1)
  node.buffer=buffer
  node.connect(gain).connect(sound.destination)
  node.start()
  options.signal?.addEventListener('abort',()=>{
   gain.gain.setTargetAtTime(0,sound.currentTime,.008)
   node.stop(sound.currentTime+.04)
  },{once:true})
 }).catch(()=>{clips.delete(cue)})
}



export function menuSwipe(node,change){
 let down
 node.addEventListener('pointerdown',e=>{
  down=e.isPrimary&&e.pointerType!=='mouse'&&!e.target.closest('button,input,select,a')?e:null
 })
 node.addEventListener('pointercancel',()=>down=null)
 node.addEventListener('pointerup',e=>{
  if(!down||down.pointerId!==e.pointerId)return
  const dx=e.clientX-down.clientX,dy=e.clientY-down.clientY
  down=null
  if(Math.abs(dx)>Math.max(42,1.6*Math.abs(dy)))change(dx<0?1:-1)
 })
}
document.addEventListener('click',e=>{
 if(e.target.closest('[data-call],.aw-stage'))return
 if(e.isTrusted&&e.target.closest('#atlas-menu button,#menu-trigger,.pokedex button:not(.dex-row,[role=tab],#dex-next,#dex-prev),#pokenav button,.music-tabs button,#music-back,body.library nav button'))selectSound(e.target.closest('#menu-trigger')?'win_open':'select')
},true)

// Keep the actual options as focusable dots. The original pocket label spans 8 tiles.
export function pocketStrip(options,host){
 const buttons=[...options.children]
 const strip=document.createElement('div')
 strip.className='pocket'
 const name=options.getAttribute('aria-label')
 strip.innerHTML='<button type="button"></button><div class="pocket-label" aria-live="polite"></div><button type="button"></button><i hidden></i>'
 const [left,label,right,ball]=strip.children
 host.insertBefore(strip,host.querySelector(':scope > button:last-of-type'))
 options.classList.add('pocket-dots')
 strip.append(options)
 buttons.forEach(b=>{b.title ||= b.textContent})
 let active=-1,dir=0
 function step(delta){
  if(active<0)return
  dir=delta
  buttons[(active+delta+buttons.length)%buttons.length].click()
  dir=0
 }
 for(const [b,delta] of [[left,-1],[right,1]]){
  b.setAttribute('aria-label',(delta<0?'Previous ':'Next ')+name)
  b.onclick=()=>step(delta)
 }
 bindKeys(strip,(e,key)=>{
  if(key!=='arrowleft'&&key!=='arrowright')return false
  e.preventDefault()
  e.stopPropagation()
  step(e.key==='ArrowLeft'?-1:1)
  if(options.contains(e.target))buttons[active].focus()
 })
 swipeStrip(strip,step)
 return index=>{
  if(index===active)return
  const old=active
  active=index
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)))
  const text=buttons[index].textContent.toUpperCase()
  label.textContent=text
  if(old>=0&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
   slidePocket(label,ball,buttons[old].textContent.toUpperCase(),text,dir||((index-old+buttons.length)%buttons.length<=buttons.length/2?1:-1))
 }
}

export function swipeStrip(node,step){
 let start
 node.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return
  start=e
  e.target.setPointerCapture(e.pointerId)
 })
 node.addEventListener('pointercancel',()=>start=null)
 node.addEventListener('pointerup',e=>{
  if(!start||start.pointerId!==e.pointerId)return
  const dx=e.clientX-start.clientX,dy=e.clientY-start.clientY
  start=null
  if(Math.abs(dx)<36||Math.abs(dx)<Math.abs(dy)*1.5)return
  step(dx<0?1:-1)
  const cancel=event=>{event.preventDefault();event.stopImmediatePropagation()}
  node.addEventListener('click',cancel,{once:true,capture:true})
  setTimeout(()=>node.removeEventListener('click',cancel,true),0)
 })
}

export function slidePocket(label,ball,previous,current,dir){
  const duration=16*1000/59.7275
  const incoming=document.createElement('span'),outgoing=document.createElement('span')
  incoming.textContent=current
  outgoing.textContent=previous
  outgoing.setAttribute('aria-hidden','true')
  label.replaceChildren(incoming,outgoing)
  const slide=(el,from,to)=>el.animate([{transform:'translateX('+from+'%)'},{transform:'translateX('+to+'%)'}],{duration,easing:'steps(8)',fill:'forwards'})
  slide(outgoing,0,-dir*100)
  slide(incoming,dir*100,0).onfinish=()=>{if(incoming.isConnected)label.textContent=current}
  ball.getAnimations().forEach(a=>a.cancel())
  ball.hidden=false
  ball.animate([{transform:'rotate(0deg)'},{transform:'rotate('+dir*180+'deg)'}],{duration,easing:'steps(16)'}).onfinish=()=>ball.hidden=true
}
