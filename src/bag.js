import {pocketStrip,selectSound,trail,placeLabel} from './emerald.js'

const pockets=['Items','Poké Balls','TMs & HMs','Key Items']
const frames=[1,3,4,2] // item_menu_icons.c, sBagSpriteAnimTable
const frame=1000/59.7275
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'')
const icon=item=>'<i class="bag-icon" aria-hidden="true" style="background-position:'+item.i%20*100/19+'% '+Math.floor(item.i/20)*100/19+'%"></i>'

export function createBag(data,areas,berryDex,jump,repaint){
 // Keep source icon indices intact. Berry links from the Pokédex go to Berry Tags.
 const berries=new Map(data.items.filter(v=>v.pocket===3).map(v=>[v.id,v.name[0]+v.name.slice(1,-6).toLowerCase()+' Berry']))
 const items=new Map(data.items.flatMap((v,i)=>v.pocket===3?[]:[[v.id,{...v,i,pocket:v.pocket===4?3:v.pocket,places:[]}]]))
 for(const [button,id] of [['open-dex','POKE_BALL'],['open-moves','TM24'],['open-berries','CHERI_BERRY']]){
  const slot=document.querySelector('#'+button+' .menu-icon')
  const i=data.items.findIndex(item=>item.id===id)
  if(slot && i>=0)slot.innerHTML=icon({i})
 }
 const rendered=new Map(areas.map(a=>[a.file,a]))
 const hidden=[]
 for(const [file,x,y,id,secret] of data.sites){
  const area=rendered.get(file),item=items.get(id)
  if(!area)continue
  const site={area,x,y,item,secret}
  item.places.push(site)
  if(secret)hidden.push(site)
  else{
   const obj=area.objects.find(o=>o.asset==='misc-item_ball.png'&&o.x===x&&o.y===y)
   if(obj){obj.item=id;obj.title=item.name+(item.move?' · '+item.move:'')}
  }
 }
 const dialog=document.createElement('dialog')
 dialog.id='bag'
 dialog.setAttribute('aria-label','Bag')
 dialog.innerHTML=`
 <div class="bag-head app-bar"><div class="app-name"><strong>BAG</strong>
 <button class="finder" aria-keyshortcuts="I" aria-pressed="false">${icon(items.get('ITEMFINDER'))}Itemfinder</button></div>
 <button class="bag-close" aria-label="Back"><i class="key key-b"></i>Back</button></div>
 <div class="bag-tabs" role="group" aria-label="pocket">${pockets.map(p=>'<button>'+p+'</button>').join('')}</div>
 <div class="bag-body">
  <div class="bag-info">
   <div class="bag-top"><div class="pack"></div></div>
   <div class="bag-tag" aria-live="polite"></div>
   <div class="bag-directions" hidden><button aria-label="Previous pickup">◀</button><span></span><button aria-label="Next pickup">▶</button></div>
   <div class="bag-places"></div>
  </div>
  <div class="bag-index"><input type="search" placeholder="Search  /" aria-label="Search all pockets">
   <div class="bag-list" aria-label="Item list"></div>
  </div>
 </div>`
 document.body.append(dialog)
 const q=s=>dialog.querySelector(s),list=q('.bag-list'),input=q('input'),tabs=[...dialog.querySelectorAll('.bag-tabs button')]
 const status=document.createElement('button')
 status.id='finder-status'
 status.hidden=true
 status.title='Turn off Itemfinder (I)'
 document.querySelector('#scene').append(status)
 const finder=q('.finder')
 let current=data.items.find(r=>!r.pocket).id,results=[],lastSignal='',timer
 const memory=pockets.map((_,i)=>[...items.values()].find(r=>r.pocket===i).id)
 const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
 function scan(label=''){
  if(status.hidden||label===lastSignal)return
  lastSignal=label
  clearInterval(timer)
  status.innerHTML=icon(items.get('ITEMFINDER'))+(label?'Item nearby':'Itemfinder')+' ×'
  if(label){
   let count=0
   timer=setInterval(()=>{
    if(++count===4)clearInterval(timer)
    selectSound('itemfinder')
   },32*frame)
  }
 }
 function toggle(on){
  clearInterval(timer)
  lastSignal=null
  status.hidden=!on
  finder.setAttribute('aria-pressed',String(on))
  scan()
  repaint()
 }
 status.onclick=()=>toggle(false)
 for(const evt of ['pointerdown','pointermove','pointerup'])status.addEventListener(evt,e=>e.stopPropagation())
 finder.onclick=()=>{returnToDex=false;dialog.close();toggle(status.hidden)}
 function pocket(n){
  input.value=''
  show(memory[(n+pockets.length)%pockets.length])
 }
 const displayPocket=pocketStrip(q('.bag-tabs'),q('.bag-head'))
 tabs.forEach((b,i)=>b.onclick=()=>pocket(i))
 function show(id,quiet=false){
  const query=normalize(input.value)
  const item=items.get(id),n=item.pocket,old=items.get(current).pocket
  results=[...items.values()].filter(r=>query?normalize(r.name+r.move).includes(query):r.pocket===n)
  if(!results.length){
   list.textContent='No matches.'
   q('.bag-tag').textContent='No matching items.'
   q('.bag-places').replaceChildren()
   q('.bag-directions').hidden=true
   return
  }
  if(!results.includes(item))return show(results[0].id,true)
  memory[n]=current=id
  if(!quiet)selectSound()
  displayPocket(n)
  const sprite=q('.pack')
  sprite.style.backgroundPosition='0 '+frames[n]*20+'%'
  if(!reduced()&&dialog.open&&!quiet){
   sprite.getAnimations().forEach(a=>a.cancel())
   if(n!==old){
    // Task_SwitchBagPocket redraws 16 tile rows during the rotating ball animation.
    list.getAnimations().forEach(a=>a.cancel())
    list.animate([{clipPath:'inset(0 0 100% 0)'},{clipPath:'inset(0)'}],{duration:16*frame,easing:'steps(16)'})
    sprite.animate([{backgroundPosition:'0 0%',transform:'translateY(-8%)'},{backgroundPosition:'0 0%',transform:'none'}],{duration:6*frame,easing:'steps(5)'})
   }else if(!quiet)sprite.animate([0,-4,4,-4,0].map((v,i)=>({transform:'rotate('+v*360/256+'deg)',offset:[0,2,6,10,12][i]/12})),{duration:12*frame})
  }
  const focus=list.contains(document.activeElement)
  list.replaceChildren()

  for(const r of results){
   const b=document.createElement('button')
   b.dataset.item=r.id
   b.tabIndex=r===item?0:-1
   b.innerHTML=icon(r)+'<span>'+r.name+(r.move?' '+r.move:'')+'</span>'
   b.setAttribute('aria-pressed',String(r===item))
   b.onclick=()=>show(r.id)
   list.append(b)
   if(focus&&item===r)b.focus({preventScroll:true})
  }
  const row=list.querySelector('[aria-pressed=true]')
  if(row)list.scrollTop=row.offsetTop-(list.clientHeight-row.offsetHeight)/2
  // Emerald maps ¥ to CHAR_CURRENCY (0xB7), the Pokédollar glyph.
  q('.bag-tag').innerHTML='<div>'+icon(item)+'<strong>'+item.name+(item.move?' · '+item.move:'')+'</strong></div><p>'+item.description+'</p>'+
   (item.price&&n!==3?'<div class="bag-cost"><span>Base ¥'+item.price+'</span><span>Sell ¥'+Math.floor(item.price/2)+'</span></div>':'')
  const places=q('.bag-places')
  places.replaceChildren()
  function action(label,fn){
   const b=document.createElement('button')
   b.textContent=label;b.onclick=()=>{returnToDex=false;dialog.close();fn()}
   places.append(b)
  }
  if(id==='POKEBLOCK_CASE')action('Open Pokéblock Case',()=>berryDex.open(null,true))
  if(id==='ITEMFINDER')action(status.hidden?'Use Itemfinder':'Turn off Itemfinder',()=>toggle(status.hidden))
  const tally=new Map()
  for(const site of item.places){
   const label=(site.secret?'Hidden · ':'')+placeLabel(site.area.name)
   tally.set(label,(tally.get(label)||0)+1)
   site.label=label
  }
  const sequence=new Map()
  for(const site of item.places){
   const label=site.label
   sequence.set(label,(sequence.get(label)||0)+1)
   action(label+(tally.get(label)>1?' ('+sequence.get(label)+')':''),()=>{
    if(site.secret)toggle(true)
    jump(site)
   })
  }
  if(!places.childElementCount)places.textContent='No mapped pickup.'
  const bar=q('.bag-directions')
  bar.hidden=item.places.length<2
  places.scrollTop=0
  if(!bar.hidden){
   const rows=[...places.children]
   const label=bar.querySelector('span')
   let pos=0
   function update(){
    label.textContent='Pickup '+(pos+1)+' / '+rows.length
   }
   update()
   function next(dir){
    pos=(pos+dir+rows.length)%rows.length
    update()
    places.scrollTop=rows[pos].offsetTop
    rows[pos].focus({preventScroll:true})
    selectSound()
   }
   bar.firstChild.onclick=()=>next(-1)
   bar.lastChild.onclick=()=>next(1)
   places.onfocusin=e=>{pos=rows.indexOf(e.target);update()}
   places.onscroll=()=>{
    pos=rows.findIndex(b=>b.offsetTop+b.offsetHeight/2>places.scrollTop)
    if(pos<0)pos=rows.length-1
    update()
   }
  }else places.onscroll=places.onfocusin=null
 }
 let returnToDex=false
 function open(id=current,fromDex=false){
  if(berries.has(id))return berryDex.open(berries.get(id))
  returnToDex=fromDex
  input.value=''
  if(!dialog.open)dialog.showModal()
  show(id,true)
  selectSound('win_open')
  trail.record('bag',()=>open(id,fromDex))
 }
 q('.bag-close').onclick=()=>dialog.close()
 dialog.onclose=()=>{
  if(dialog.open)return
  if(returnToDex&&trail.kind==='bag'&&!trail.busy&&!document.querySelector('dialog[open]')&&trail.back())return
  trail.closed('bag')
 }
 input.oninput=()=>show(current,true)
 dialog.onkeydown=e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return
  const key=e.key.toLowerCase()
  if(e.target===input){
   if(key==='escape'||key==='enter'||key==='arrowdown'){
    e.preventDefault()
    if(key==='escape'){input.value='';show(current,true)}
    ;(list.querySelector('[aria-pressed=true]')||finder).focus()
   }
   return
  }
  const n=items.get(current).pocket
  if(e.target.closest('.bag-places')&&['arrowdown','arrowup'].includes(key)){
   e.preventDefault()
   if(!q('.bag-directions').hidden){
    q('.bag-directions')[key==='arrowdown'?'lastChild':'firstChild'].click()
    return
   }
   const to=key==='arrowdown'?e.target.nextElementSibling:e.target.previousElementSibling
   to?.focus()
   return
  }
  if(key==='arrowleft'||key==='arrowright')pocket(n+(key==='arrowleft'?-1:1))
  else if(key==='arrowdown'||key==='arrowup'){
   const i=results.indexOf(items.get(current))
   const row=results[i+(key==='arrowdown'?1:-1)]
   if(row)show(row.id)
  }else if(key==='/'||key==='select')input.focus()
  else if(key==='b'){if(e.target.closest('.bag-places'))list.querySelector('[aria-pressed=true]')?.focus();else dialog.close()}
  else if(key==='i'&&!e.repeat)finder.click()
  else if(key==='a'&&!e.repeat){
   const buttons=q('.bag-places').children
   if(e.target.closest('.bag-places button'))e.target.click()
   else if(buttons.length===1)buttons[0].click()
   else buttons[0]?.focus()
  }
  else return
  e.preventDefault()
 }
 let start
 q('.bag-body').onpointerdown=e=>{start=[e.clientX,e.clientY]}
 q('.bag-body').onpointerup=e=>{
  if(!start)return
  const dx=e.clientX-start[0],dy=e.clientY-start[1]
  start=null
  if(Math.abs(dx)>50&&Math.abs(dx)>2*Math.abs(dy)){
   const cancel=event=>{event.preventDefault();event.stopPropagation()}
   dialog.addEventListener('click',cancel,{once:true,capture:true})
   setTimeout(()=>dialog.removeEventListener('click',cancel,true),0)
   pocket(items.get(current).pocket+(dx>0?-1:1))
  }
 }
 trail.mount(q('.bag-head'))
 return {open,hidden,scan,toggle:()=>toggle(status.hidden),get searching(){return !status.hidden},get active(){return dialog.open}}
}
