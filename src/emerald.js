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
for(const input of document.querySelectorAll('input[type=range]:not(.directory-slider)')){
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
 if(document.body.classList.contains('library')&&parent!==window){
  parent.postMessage({action:'cue',cue},new URL('http://127.0.0.1:8767/',location.href).origin)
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
 if(e.isTrusted&&e.target.closest('#atlas-menu button,#menu-trigger,.pokedex button:not(.dex-row,[role=tab]),#pokenav button,.music-tabs button,#music-back,body.library nav button'))selectSound(e.target.closest('#menu-trigger')?'win_open':'select')
},true)

// Keep the options as internal actions for shortcuts and history, out of the tab order.
export function pocketStrip(options,host){
 const buttons=[...options.children]
 const strip=document.createElement('div')
 strip.className='pocket'
 const name=options.getAttribute('aria-label')
 strip.innerHTML='<button type="button"></button><div class="pocket-label" aria-live="polite"></div><button type="button"></button><i hidden></i>'
 const [left,label,right,ball]=strip.children
 host.insertBefore(strip,host.querySelector(':scope > button:last-of-type'))
 options.hidden=true
 strip.setAttribute('role','group')
 strip.setAttribute('aria-label',name)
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

// Bug reports stay in memory until the visitor reviews and confirms them.
export function bugReporter(trigger,scene,prepare,locate){
 const get=id=>document.getElementById('bug-'+id)
 const dialog=get('report'),form=get('form'),fields=form.querySelector('fieldset')
 const send=get('send'),consent=get('consent'),status=get('status'),file=get('file')
 const banner=get('marking'),photo=get('photo'),pin=get('pin'),link=get('link')
 let marking=false,busy=false,reviewing=false,token='',widget,version=0
 const say=message=>status.textContent=message
 trigger.onclick=()=>{
  // Reopening retains the draft but requires a fresh review and consent.
  if(reviewing)edit()
  link.href='https://github.com/manuclavel/love-letter-to-hoenn/issues'
  link.textContent='View public reports ↗'
  prepare()
  dialog.showModal()
 }
 get('close').onclick=()=>dialog.close()
 dialog.oncancel=e=>{if(busy)e.preventDefault()}
 function clearChallenge(){
  version++
  if(widget!=null)window.turnstile.remove(widget)
  widget=undefined
  token=''
 }
 function edit(){
  clearChallenge()
  reviewing=false
  get('edit').hidden=false
  for(const id of ['preview','review','edit-again'])get(id).hidden=true
  consent.checked=false
  say('')
  send.textContent='Review report'
  send.disabled=false
 }
 get('edit-again').onclick=edit
 function endMark(){
  marking=false
  scene.classList.remove('marking')
  banner.hidden=true
  dialog.showModal()
  get('mark').focus()
 }
 get('mark').onclick=()=>{
  dialog.close()
  marking=true
  banner.hidden=false
  scene.classList.add('marking')
  banner.querySelector('button').focus()
 }
 banner.querySelector('button').onclick=endMark
 document.addEventListener('keydown',e=>{
  if(!marking)return
  if(e.key==='Escape'||e.key.toLowerCase()==='b'){e.preventDefault();endMark()}
  if(e.key==='Enter'&&document.activeElement!==banner.querySelector('button'))e.preventDefault()
  if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','+','-','='].includes(e.key))e.stopImmediatePropagation()
 },true)
 pin.querySelector('button').onclick=()=>{pin.hidden=true;pin.firstElementChild.textContent=''}
 get('add').onclick=()=>file.click()
 photo.querySelector('button').onclick=()=>{
  photo.hidden=true
  photo.firstElementChild.removeAttribute('src')
  file.value=''
 }
 let imageVersion=0
 file.onchange=async()=>{
  const selected=file.files[0]
  if(!selected)return
  photo.querySelector('button').click()
  send.disabled=true
  const job=++imageVersion
  say('Preparing screenshot…')
  try{
   if(!['image/png','image/webp','image/jpeg'].includes(selected.type)||selected.size>10000000)throw Error()
   const bitmap=await createImageBitmap(selected)
   if(job!==imageVersion){bitmap.close();return}
   const canvas=document.createElement('canvas'),scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height))
   canvas.width=Math.max(1,Math.round(bitmap.width*scale))
   canvas.height=Math.max(1,Math.round(bitmap.height*scale))
   const ctx=canvas.getContext('2d')
   ctx.fillStyle='white'
   ctx.fillRect(0,0,canvas.width,canvas.height)
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
   bitmap.close()
   const url=canvas.toDataURL('image/jpeg',.84)
   if(url.length>1400000)throw Error()
   photo.firstElementChild.src=url
   photo.hidden=false
   say('')
  }catch{if(job===imageVersion)say('Choose a smaller PNG, JPEG or WebP under 10 MB.')}
  finally{if(job===imageVersion)send.disabled=false}
 }
 function available(){send.disabled=!token||!consent.checked||busy}
 consent.onchange=available
 async function verify(){
  clearChallenge()
  const run=version
  available()
  try{
   const response=await fetch('/api/bugs',{cache:'no-store'})
   if(!response.ok)throw Error()
   const {siteKey}=await response.json()
   if(!siteKey)throw Error()
   if(!window.turnstile)await new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.onload=resolve;script.onerror=reject
    document.head.append(script)
   })
   if(run!==version)return
   widget=window.turnstile.render(get('verify'),{sitekey:siteKey,action:'report_bug',size:'flexible',
    callback:value=>{if(run!==version)return;token=value;available()},
    'expired-callback':()=>{if(run!==version)return;token='';available()},
    'error-callback':()=>{if(run!==version)return;token='';available();say('Verification failed. Edit and review to retry.')}
   })
  }catch{if(run===version)say('Submission unavailable here. Nothing was sent. You can report directly on GitHub below.')}
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(busy||send.disabled)return
  const category=get('category').value,description=get('description').value.trim(),location=pin.firstElementChild.textContent
  if(description.length<5)return say('Please add a little more detail.')
  if(!reviewing){
   reviewing=true
   say('')
   get('preview').textContent=category+'\n\n'+description
   get('edit').hidden=true
   for(const id of ['preview','review','edit-again'])get(id).hidden=false
   send.textContent='Publish report'
   dialog.scrollTop=0
   return verify()
  }
  if(!consent.checked||!token)return
  fields.disabled=get('close').disabled=busy=true
  say('Publishing…')
  try{
   const response=await fetch('/api/bugs',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({category,description,location,photo:photo.hidden?null:photo.firstElementChild.src.split(',')[1],publicReport:true,token})})
   const result=await response.json()
   if(!response.ok||!Number.isInteger(result.number))throw Error(result.error||'Unable to confirm publication.')
   fields.disabled=false
   form.reset()
   pin.querySelector('button').click()
   photo.querySelector('button').click()
   edit()
   say('Published as GitHub issue #'+result.number+'.')
   link.href='https://github.com/manuclavel/love-letter-to-hoenn/issues/'+result.number
   link.textContent='View public issue #'+result.number+' ↗'
   link.focus()
  }catch(error){
   say(error.message+' Check GitHub before retrying.')
   verify()
  }finally{fields.disabled=get('close').disabled=busy=false}
 }
 return {get marking(){return marking},pick(px,py){
  // This crop is just a local confirmation. Only the coordinates go to GitHub.
  const source=document.getElementById('world')
  const crop=pin.querySelector('canvas'),ctx=crop.getContext('2d')
  const bounds=source.getBoundingClientRect()
  const sx=source.width/bounds.width,sy=source.height/bounds.height
  ctx.fillStyle='#394858'
  ctx.fillRect(0,0,112,80)
  ctx.imageSmoothingEnabled=false
  ctx.drawImage(source,(px-56)*sx,(py-40)*sy,112*sx,80*sy,0,0,112,80)
  ctx.strokeStyle='#fff';ctx.lineWidth=4;ctx.strokeRect(50,34,12,12)
  ctx.strokeStyle='#be3827';ctx.lineWidth=2;ctx.strokeRect(50,34,12,12)
  pin.firstElementChild.textContent=locate(px,py)
  pin.hidden=false
  endMark()
 }}
}

// One cursor per document. Put it in the active dialog so it can paint above the backdrop.
const keyCursor=document.createElement('span')
keyCursor.className='keyboard-pointer'
keyCursor.setAttribute('aria-hidden','true')
let keyboard=false,cursorFrame=0
function positionCursor(){
 cursorFrame=0
 const target=document.activeElement
 if(!keyboard||!target||target===document.body||target.matches('dialog,iframe,[aria-activedescendant],:disabled')){
  keyCursor.remove()
  return
 }
 // These controls already indicate selection through their own artwork.
 if(target.matches('.tc-badge,.tc-slots button,.dex-tabs [role=tab],.dex-row[aria-selected=true],:is(.bag-list,.berry-list,.case-list,.mv-types,.pn-leaders) [aria-pressed=true],.mv-list [aria-current],.bag-places button')){
  keyCursor.remove()
  return
 }
 const box=target.getBoundingClientRect()
 const y=box.top+box.height/2
 if(!box.width||!box.height||y<0||y>innerHeight){
  keyCursor.remove()
  return
 }
 const host=target.closest('dialog')||document.body
 if(keyCursor.parentNode!==host)host.append(keyCursor)
 const inset=target.matches('#atlas-menu>*,#weather-menu button,.guide-grid section>button')?2:-15
 // Keep the focus marker outside the text between the two pocket arrows.
 const right=target.matches('.pocket>button:nth-child(3),.mv-switch [data-step="1"]')
 keyCursor.style.transform=right?'scaleX(-1)':'none'
 keyCursor.style.left=Math.max(0,Math.min(innerWidth-16,Math.round(right?box.right-5:box.left+inset)))+'px'
 keyCursor.style.top=Math.round(y-8)+'px'
}
function queueCursor(){
 if(keyboard&&!cursorFrame)cursorFrame=requestAnimationFrame(positionCursor)
}
function pointerMode(){
 keyboard=false
 document.documentElement.dataset.input='pointer'
 keyCursor.remove()
}
window.addEventListener('pointerdown',pointerMode,true)
window.addEventListener('blur',pointerMode)
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||['Shift','Control','Alt','Meta'].includes(e.key))return
 keyboard=true
 document.documentElement.dataset.input='keyboard'
 queueCursor()
},true)
for(const name of ['focusin','focusout','scroll','transitionend','close'])
 document.addEventListener(name,queueCursor,true)
window.addEventListener('resize',queueCursor)

// Native range input for the scrollable directories. A drag selects a row;
// scrolling the list independently tracks the viewport without triggering previews.
export function directorySlider(list,label,select){
 const slider=document.createElement('input')
 slider.type='range'
 slider.className='directory-slider'
 slider.setAttribute('aria-label',label)
 slider.min=slider.max=slider.value=0
 list.after(slider)
 let expected=0

 // Only sonify user scrolling. Opening a menu or filtering its rows can
 // also move scrollTop. Keep those changes silent.
 const tick=()=>selectSound('dex_scroll')
 let until=0,anchor=0
 function browsing(){
  if(performance.now()>until)anchor=list.scrollTop
  until=performance.now()+250
 }
 list.addEventListener('wheel',browsing,{passive:true})
 list.addEventListener('touchmove',browsing,{passive:true})
 list.addEventListener('scroll',()=>{
  if(performance.now()>until)return
  until=performance.now()+250
  const height=list.querySelector('button:not([hidden])')?.offsetHeight||36
  if(Math.abs(list.scrollTop-anchor)>=height-1){
   anchor=list.scrollTop
   tick()
  }
 })
 slider.addEventListener('input',()=>{until=0;tick()})
 slider.onwheel=e=>{
  if(e.ctrlKey||!e.deltaY)return
  e.preventDefault()
  browsing()
  list.scrollTop+=e.deltaY*(e.deltaMode===1?36:e.deltaMode===2?list.clientHeight:1)
 }
 // Browsing these lists must not trigger the action attached to a row.
 if(!select){
  const sync=()=>{
   const max=Math.max(0,list.scrollHeight-list.clientHeight)
   slider.max=max
   slider.disabled=!max
   slider.value=list.scrollTop
  }
  slider.oninput=()=>{list.scrollTop=slider.valueAsNumber}
  list.addEventListener('scroll',sync)
  new ResizeObserver(sync).observe(list)
  new MutationObserver(sync).observe(list,{childList:true,subtree:true,attributeFilter:['hidden']})
  sync()
  return
 }
 slider.oninput=()=>select(slider.valueAsNumber)
 list.addEventListener('scroll',()=>{
  const max=list.scrollHeight-list.clientHeight
  if(max<=0||Math.abs(list.scrollTop-expected)<.5)return
  expected=list.scrollTop
  slider.value=Math.round(list.scrollTop/max*Number(slider.max))
  slider.removeAttribute('aria-valuetext')
 })
 return (rows,index)=>{
  expected=list.scrollTop
  slider.max=Math.max(0,rows.length-1)
  slider.disabled=rows.length<2
  slider.hidden=!rows.length
  slider.value=Math.max(0,index)
  if(rows[index])slider.setAttribute('aria-valuetext',rows[index].name+' ('+(index+1)+' of '+rows.length+')')
  else slider.removeAttribute('aria-valuetext')
 }
}
