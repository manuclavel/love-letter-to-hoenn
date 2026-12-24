import {trail,selectSound} from './emerald.js'
import {battlePlayer} from './move_player.js'

const pad=n=>String(n).padStart(3,'0')
const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'')
export function createMoves(parent){
 const d=document.createElement('dialog')
 d.id='move-dex'
 d.setAttribute('aria-label','Move Dex')
 d.innerHTML=`
 <div class="mv-top titlebar"><button class="mv-back"><i class="key key-b"></i>Back</button><strong>MOVE DEX</strong></div>
 <div class="mv-layout">
  <aside><input type="search" aria-label="Search moves" placeholder="Search moves">
   <div class="mv-list"></div>
  </aside>
  <div class="mv-detail">
   <section></section>
  </div>
 </div>`
 document.body.append(d)
 const q=s=>d.querySelector(s),panel=q('section'),list=q('.mv-list'),search=q('input')
 let data,all,moves,pending,results=[],m,player
 const badge=type=>'<img alt="'+type+'" src="'+data.badges[type]+'">'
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
 function renderList(){
  const query=norm(search.value)
  results=all.filter(r=>!query||norm(r.name).includes(query)||pad(r.id).startsWith(query)||String(r.id)===query)
  list.innerHTML=results.map(r=>'<button data-move="'+r.key+'" tabindex="-1"><span>'+r.name+'</span>'+badge(r.type)+'</button>').join('')
  if(!results.length){
   reset()
   list.textContent='No matches.'
   panel.textContent=''
   return
  }
  choose(results.includes(m)?m:results[0])
 }
 function choose(row){
  if(!row)return
  m=row
  const old=list.querySelector('[aria-current]')
  if(old){old.removeAttribute('aria-current');old.tabIndex=-1}
  const b=list.querySelector('[data-move="'+m.key+'"]')
  b.tabIndex=0
  b.setAttribute('aria-current','true')
  if(b.offsetTop<list.scrollTop||b.offsetTop+b.offsetHeight>list.scrollTop+list.clientHeight)
   list.scrollTop=b.offsetTop-(list.clientHeight-b.offsetHeight)/2
  if(list.contains(document.activeElement))b.focus({preventScroll:true})
  reset()
  panel.scrollTop=0
  panel.innerHTML=`<article>
   <div class="mv-heading">
    ${badge(m.type)}<h2>${m.name}</h2><span>PP ${m.pp}/${m.pp}</span>
   </div>
   <div class="mv-effect">
    <dl><dt>POWER</dt><dd>${m.power<2?'---':m.power}</dd>
        <dt>ACCURACY</dt><dd>${m.accuracy||'---'}</dd></dl>
    <p>${m.text.replace(/- /g,'-')}</p>
   </div>
   ${m.preview?'<div class="mv-stage"><canvas width="240" height="160" aria-label="'+m.name+' preview"></canvas><span role="status"></span></div><button class="action" disabled>Play</button>':''}
  </article>`
  if(m.preview){
   player=battlePlayer(q('canvas'),q('article button'),q('.mv-stage span'))
   player.load('/pokedex/move-'+m.id+'.bin')
  }
  if(!trail.busy&&d.open){
   const key=m.key,query=search.value
   trail.record('moves',()=>open(key,query),{replace:trail.kind==='moves'})
  }
 }
 search.oninput=renderList
 list.onclick=e=>{
  const button=e.target.closest('button')
  if(button){selectSound();choose(moves[button.dataset.move])}
 }
 d.onkeydown=e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||!data)return
  const k=e.key.toLowerCase()
  if(k==='arrowup'||k==='arrowdown')choose(results[results.indexOf(m)+(k==='arrowup'?-1:1)])
  else if(e.target===search){
   if(k==='enter')list.querySelector('[aria-current]')?.focus()
   else if(k==='escape'&&search.value){search.value='';renderList()}
   else return
  }else if(k==='b'){if(!e.repeat)back()}
  else if(k==='/')search.focus()
  else if(k==='a'&&!e.repeat)player?.play()
  else return
  e.preventDefault()
 }
 async function open(key='TACKLE',query=''){
  parent.close()
  if(!d.open)d.showModal()
  if(!data){
   panel.textContent='Loading moves…'
   try{
    pending??=fetch('/pokedex/moves.json').then(r=>r.json())
    data=await pending
   }catch{pending=null;panel.textContent='Moves could not load. Close and retry.';return}
   moves=data.moves
   all=Object.values(moves)
  }
  if(!d.open)return
  m=moves[key];search.value=query
  renderList()
  list.querySelector('[aria-current]')?.focus({preventScroll:true})
 }
 return open
}
