import {pocketStrip,swipeStrip,trail,selectSound} from './emerald.js'
import {battlePlayer} from './move_player.js'

const pad=n=>String(n).padStart(3,'0')
const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'')
export function createMoves(parent){
 const d=document.createElement('dialog')
 d.id='move-dex'
 d.setAttribute('aria-label','Move Dex')
 d.innerHTML=`
 <div class="mv-top app-bar"><strong>MOVE DEX</strong>
  <div class="mv-mode" role="group" aria-label="Move summary">
   <button data-mode="battle">Battle</button><button data-mode="contest">Contest</button>
  </div><button class="mv-back" aria-label="Back"><i class="key key-b"></i>Back</button></div>
 <div class="mv-layout">
  <aside>
   <div class="mv-switch">
    <button class="mv-filter" aria-expanded="false" aria-controls="move-groups">Jump to type</button>
    <button aria-label="Previous type" data-step="-1"></button>
    <button aria-label="Next type" data-step="1"></button>
   </div>
   <div class="mv-types window" id="move-groups" role="group" aria-label="Move groups" hidden></div>
   <input type="search" aria-label="Search moves" placeholder="Search moves">
   <div class="mv-book"><div class="mv-list"></div>
    <div class="mv-rail"><button aria-label="Scroll up"></button><div><i></i></div><button aria-label="Scroll down"></button></div>
   </div>
  </aside>
  <div class="mv-detail"><section></section></div>
 </div>`
 document.body.append(d)
 const q=s=>d.querySelector(s),panel=q('section'),list=q('.mv-list'),search=q('input')
 let data,all,moves,pending,results=[],m,player
 const badge=type=>'<img alt="'+type+'" src="'+data.badges[type]+'">'
 const types=q('.mv-types'),filter=q('.mv-filter')
 let groups=[],contest=false
 const displayMode=pocketStrip(q('.mv-mode'),q('.mv-top'))
 const kind=row=>contest?row.contest:row.type
 function hearts(value,jam=false){
  return '<span class="mv-hearts" role="img" aria-label="'+(value??0)+' hearts">'+
   Array.from({length:8},(_,i)=>'<i style="--heart:'+((jam?2:0)+(i<value?1:0))+'"></i>').join('')+'</span>'
 }
 function configure(autoplay=false){
  const restoreFocus=list.contains(document.activeElement)||types.contains(document.activeElement)||panel.contains(document.activeElement)
  d.classList.toggle('mv-contest',contest)
  displayMode(Number(contest))
  const order=contest?['Cool','Beauty','Cute','Smart','Tough']:Array.from(new Set(Object.values(moves).map(kind))).sort()
  groups=['',...order]
  all=Object.values(moves).sort((a,b)=>order.indexOf(kind(a))-order.indexOf(kind(b))||a.name.localeCompare(b.name,'en'))
  types.innerHTML=groups.map(t=>'<button data-group="'+t+'">'+(t?badge(t):'All moves')+'</button>').join('')
  filter.textContent=contest?'Category':'Jump to type'
  expand(false)
  renderList(undefined,autoplay)
  if(restoreFocus)(list.querySelector('[aria-current]')||search).focus({preventScroll:true})
 }
 function toggle(next){
  if(!data||next===contest)return
  selectSound('dex_page')
  contest=next
  configure()
 }
 q('.mv-mode').onclick=e=>{
  const button=e.target.closest('button')
  if(button)toggle(button.dataset.mode==='contest')
 }
 const picker=q('.mv-switch'),rail=q('.mv-rail'),track=q('.mv-rail div')
 function expand(show){
  filter.setAttribute('aria-expanded',String(show))
  types.hidden=!show
  if(show)types.querySelector('[aria-pressed=true]')?.focus()
 }
 function changeGroup(next){
  selectSound()
  expand(false)
  search.value=''
  renderList(next)
  filter.focus({preventScroll:true})
 }
 function step(delta){
  const order=groups.slice(1)
  if(order.length)changeGroup(order[(order.indexOf(m?kind(m):'')+delta+order.length)%order.length])
 }
 picker.onclick=e=>{
  if(!data)return
  const b=e.target.closest('button')
  if(b===filter)expand(types.hidden)
  else if(b)step(Number(b.dataset.step))
 }
 swipeStrip(picker,delta=>{if(data)step(delta)})
 types.onclick=e=>{
  const b=e.target.closest('button')
  if(b)changeGroup(b.dataset.group)
 }
 d.addEventListener('pointerdown',e=>{if(!picker.contains(e.target)&&!types.contains(e.target))expand(false)})
 types.onfocusout=e=>{if(e.relatedTarget&&!types.contains(e.relatedTarget)&&!picker.contains(e.relatedTarget))expand(false)}
 function syncScroll(){
  const max=list.scrollHeight-list.clientHeight
  rail.style.visibility=max>1?'visible':'hidden'
  track.firstElementChild.style.top=(max>0?list.scrollTop/max:0)*100+'%'
  rail.firstElementChild.disabled=list.scrollTop<1
  rail.lastElementChild.disabled=list.scrollTop>=max-1
 }
 list.onscroll=syncScroll
 rail.onclick=e=>{
  const b=e.target.closest('button')
  if(b)list.scrollBy(0,(b===rail.firstElementChild?-1:1)*list.querySelector('button').offsetHeight)
 }
 function seek(e){
  const rect=track.getBoundingClientRect()
  list.scrollTop=(e.clientY-rect.top)/rect.height*(list.scrollHeight-list.clientHeight)
 }
 track.onpointerdown=e=>{track.setPointerCapture(e.pointerId);seek(e)}
 track.onpointermove=e=>{if(track.hasPointerCapture(e.pointerId))seek(e)}
 function back(){
  d.close()
  if(!trail.back())trail.closed('moves')
 }
 function reset(){
  player?.dispose()
  player=null
 }
 d.onclose=()=>{if(!d.open)reset()}
 d.oncancel=e=>{e.preventDefault();back()}
 q('.mv-back').onclick=back
 trail.mount(q('.mv-top'))
 function renderList(jump,autoplay=false){
  const query=norm(search.value)
  list.scrollTop=0
  results=all.filter(r=>!query||norm(r.name).includes(query)||pad(r.id).startsWith(query)||String(r.id)===query)
  list.innerHTML=groups.slice(1).map(type=>{
   const rows=results.filter(r=>kind(r)===type)
   if(!rows.length)return ''
   return '<div class="mv-group" role="group" aria-label="'+type+'">'+
    '<div class="mv-label">'+badge(type)+'</div>'+
    rows.map(r=>'<button data-move="'+r.key+'" tabindex="-1">'+r.name+'</button>').join('')+'</div>'
  }).join('')
  requestAnimationFrame(syncScroll)
  if(!results.length){
   reset()
   list.innerHTML='<button class="mv-clear">No matches. Reset?</button>'
   panel.textContent='Try another type or search term.'
   return
  }
  const first=results.find(r=>kind(r)===jump)
  choose(first||(results.includes(m)?m:results[0]),autoplay)
  if(first)list.scrollTop=list.querySelector('[aria-current]').parentElement.offsetTop
 }
 new ResizeObserver(()=>{
  if(!d.open)return
  syncScroll()
  const selected=list.querySelector('[aria-current]')
  selected?.scrollIntoView({block:'nearest'})
 }).observe(list)
 function choose(row,autoplay=false){
  if(!row)return
  m=row
  filter.textContent=kind(m).toUpperCase()
  filter.setAttribute('aria-label',(contest?'Category':'Jump to type')+', '+kind(m))
  for(const item of types.children)item.setAttribute('aria-pressed',String(item.dataset.group===kind(m)))
  const old=list.querySelector('[aria-current]')
  if(old){old.removeAttribute('aria-current');old.tabIndex=-1}
  const b=list.querySelector('[data-move="'+m.key+'"]')
  b.tabIndex=0
  b.setAttribute('aria-current','true')
  if(b.offsetTop<list.scrollTop+b.parentElement.firstElementChild.offsetHeight||b.offsetTop+b.offsetHeight>list.scrollTop+list.clientHeight)
   list.scrollTop=b.offsetTop-Math.max(b.parentElement.firstElementChild.offsetHeight,(list.clientHeight-b.offsetHeight)/2)
  if(list.contains(document.activeElement)||panel.contains(document.activeElement))b.focus({preventScroll:true})
  reset()
  panel.scrollTop=0
  panel.innerHTML=contest?`<article>
   <div class="mv-heading">${badge(m.contest)}<h2>${m.name}</h2></div>
   <div class="mv-effect"><dl>
    <div><dt>APPEAL</dt><dd>${hearts(m.appeal)}</dd></div>
    <div><dt>JAM</dt><dd>${hearts(m.jam,true)}</dd></div>
   </dl></div>
   <p class="panel">${m.effect}</p>
  </article>`:`<article>
   <div class="mv-heading">
    ${badge(m.type)}<h2>${m.name}</h2>
   </div>
   <div class="mv-effect">
    <dl><div><dt>POWER</dt><dd>${m.power<2?'---':m.power}</dd></div>
        <div><dt>ACCURACY</dt><dd>${m.accuracy||'---'}</dd></div>
        <div><dt>PP</dt><dd>${m.pp}/${m.pp}</dd></div></dl>

   </div>
   ${m.preview?'<div class="mv-stage"><canvas width="240" height="160" aria-label="'+m.name+' preview"></canvas><span role="status"></span></div><button class="action" disabled>Play</button>':''}
   <p class="panel">${m.text.replace(/- /g,'-')}</p>
  </article>`
  if(!contest&&m.preview){
   player=battlePlayer(q('canvas'),q('article button'),q('.mv-stage span'))
   player.load('/pokedex/move-'+m.id+'.bin',autoplay)
  }
  if(!trail.busy&&d.open){
   const key=m.key,query=search.value,mode=contest
   trail.record('moves',()=>open(key,query,mode),{replace:trail.kind==='moves'})
  }
 }
 search.oninput=()=>renderList()
 list.onclick=e=>{
  const button=e.target.closest('button')
  if(button?.classList.contains('mv-clear')){search.value='';renderList();search.focus();return}
  if(button){selectSound();choose(moves[button.dataset.move],true)}
 }
 d.onkeydown=e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||!data)return
  const k=e.key.toLowerCase()
  if(!types.hidden&&(k==='escape'||k==='b')){expand(false);filter.focus()}
  else if(types.contains(e.target)&&['arrowup','arrowdown','arrowleft','arrowright'].includes(k)){
   const i=groups.indexOf(e.target.dataset.group)
   const across=!contest&&getComputedStyle(types).display==='grid'?(i ? (groups.length-1)/2 : 0):1
   const delta={arrowup:-1,arrowdown:1,arrowleft:-across,arrowright:across}[k]
   const next=across>1&&k==='arrowright'&&i>across?i-across:
    across>1&&k==='arrowleft'&&i<=across?i+across:(i+delta+groups.length)%groups.length
   types.children[next].focus()
  }
  else if(e.target!==search&&(k==='arrowleft'||k==='arrowright'))step(k==='arrowleft'?-1:1)
  else if(['arrowup','arrowdown','pageup','pagedown'].includes(k)||(e.target!==search&&['home','end'].includes(k))){
   const page=Math.max(1,Math.floor(list.clientHeight/(list.querySelector('button')?.offsetHeight||36))-1)
   const at=results.indexOf(m)
   const index={home:0,end:results.length-1,arrowup:at-1,arrowdown:at+1,pageup:at-page,pagedown:at+page}[k]
   const row=results[Math.max(0,Math.min(index,results.length-1))]
   if(row&&row!==m){selectSound('dex_scroll');choose(row)}
  }
  else if(e.target===search){
   if(k==='enter')list.querySelector('[aria-current]')?.focus()
   else if(k==='escape'&&search.value){search.value='';renderList()}
   else return
  }else if(k==='b'){if(!e.repeat)back()}
  else if(k==='/')search.focus()
  else if(k==='c'&&!e.repeat)toggle(!contest)
  else if((k==='a'||(k==='enter'&&list.contains(e.target)))&&!e.repeat)player?.play()
  else return
  e.preventDefault()
 }
 async function open(key='TACKLE',query='',mode=false,autoplay=false){
  parent.close()
  if(!d.open)d.showModal()
  if(!data){
   panel.textContent='Loading moves…'
   try{
    pending??=fetch('/pokedex/moves.json').then(r=>r.json())
    data=await pending
   }catch{pending=null;panel.textContent='Moves could not load. Close and retry.';return}
   moves=data.moves
  }
  if(!d.open)return
  contest=mode
  m=moves[key];search.value=query
  configure(autoplay)
  list.querySelector('[aria-current]')?.focus({preventScroll:true})
 }
 return open
}
