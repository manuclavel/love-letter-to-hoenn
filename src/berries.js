// Shared menu pass
import {Round,play,lineup} from './blender.js'
const tastes=['Spicy','Dry','Sweet','Bitter','Sour']
const conditions=['Cool','Beauty','Cute','Smart','Tough']
const colors=['Red','Blue','Pink','Green','Yellow','Purple','Indigo','Brown','Light Blue','Olive','Gray','Black','White','Gold']

// Emerald's CalculatePokeblock uses hundredths of an RPM and integer divisions.
export function blend(items,rpm,random=Math.floor(Math.random()*65536)){
 const n=items.length
 if(n<2||n>4||!Number.isFinite(rpm)||rpm<0||rpm>655.35)throw RangeError('Invalid recipe')
 const sums=tastes.map((_,i)=>items.reduce((s,b)=>s+b.flavors[i],0))
 const diff=sums.map((v,i)=>v-sums[(i+1)%5])
 const penalty=diff.filter(v=>v<0).length
 const factor=100+Math.floor(Math.round(rpm*100)/333)
 let values=diff.map(v=>Math.floor((Math.max(0,v-penalty)*factor+50)/100))
 const count=values.filter(Boolean).length
 const max=Math.max(...values)
 const duplicate=new Set(items.map(b=>b.name)).size<n
 const id=!count||penalty>3||duplicate?12:count>3?13:count===3?11:max>50?14:
  values.indexOf(max)+(count===2?6:1)
 if(id===12){
  const flags=[28,22,19,26,25,14,13,11,7,21][random%10]
  values=values.map((_,i)=>flags>>i&1?2:0)
 }
 values=values.map(v=>Math.min(v,255))
 const feel=Math.max(0,Math.floor(items.reduce((s,b)=>s+b.smoothness,0)/n)-n)
 return {id,color:colors[id-1],values,level:Math.max(...values),feel}
}

function source(n){
 if(n<=8)return 'Daily gift at the Pretty Petal Flower Shop on Route 104.'
 if(n<=10)return 'Daily gift from the Berry Master’s wife on Route 123.'
 if(n<=15)return 'Route 120 gift for Trainer IDs ending in '+(n-11)+' or '+(n-6)+'.'
 if(n<=20)return 'Daily gift on Route 114.'
 if(n<=30)return 'Visit the Berry Master on Route 123 or Kiri in Sootopolis.'
 if(n<=35)return 'Tell the Berry Master’s wife on Route 123 “'+['GREAT BATTLE','CHALLENGE CONTEST','OVERWHELMING LATIAS','COOL LATIOS','SUPER HUSTLE'][n-31]+'”.'
 if(n===36)return 'Grows on Mirage Island.'
 if(n<=40)return 'Trade for a Pokémon holding this Berry.'
 if(n<=42)return 'Show Scott all seven '+(n===41?'Silver':'Gold')+' Symbols at the Battle Frontier.'
 return 'Event Berry. These are the default values before custom event data.'
}
const icon=i=>'<i class="fruit" style="background-position:'+i*100/42+'% 0"></i>'
const number=i=>String(i+1).padStart(2,'0')
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
const caseKey='hoenn.pokeblocks.v1'
function readCase(){
 try{
  const saved=JSON.parse(localStorage.getItem(caseKey)||'[]')
  return saved.filter(b=>Number.isInteger(b.id)&&colors[b.id-1]&&Number.isFinite(b.rpm)&&Number.isFinite(b.feel)
   &&Array.isArray(b.values)&&b.values.length===5&&b.values.every(Number.isFinite)
   &&Array.isArray(b.ids)&&b.ids.length>=2&&b.ids.length<=4&&b.ids.every(i=>Number.isInteger(i)&&i>=0&&i<43))
 }catch{return []}
}
function blockIcon(id){return '<i class="cube" style="background-position:'+(id-1)*100/13+'% 0"></i>'}
function graph(labels,values){
 // The axes of use_screen/graph.bin are Cool, Beauty, Cute, Smart, Tough.
 const max=Math.max(40,...values)
 const points=[[58,18],[92,44],[79,85],[37,85],[24,44]].map(([x,y],i)=>{
  const fraction=Math.max(.08,values[i]/max)
  return [58+(x-58)*fraction,54+(y-54)*fraction].join(',')
 })
 return '<div class="radar"><svg aria-hidden="true" viewBox="0 0 116 104"><polygon points="'+points.join(' ')+'"/></svg><div>'+
  labels.map((l,i)=>'<div>'+l+' <b>'+values[i]+'</b></div>').join('')+'</div></div>'
}
// Composite the native case windows and chart over the current menu surface.
// Sample only the backdrop palette, before scaling, so no edges are blended.
async function menuLayers(host){
 await Promise.all(['case','graph','tag','tables','garden'].map(async name=>{
  const art=new Image()
  art.src='/berries/'+name+'.png'
  await art.decode()
  const canvas=document.createElement('canvas')
  canvas.width=art.naturalWidth
  canvas.height=art.naturalHeight
  const ctx=canvas.getContext('2d')
  ctx.drawImage(art,0,0)
  if(name==='garden'){
   // Exclude the grass-to-soil transition from the repeated garden strip.
   canvas.width=32
   ctx.drawImage(art,-16,0)
   host.style.setProperty('--berry-garden','url('+canvas.toDataURL()+')')
   return
  }
  const frame=ctx.getImageData(0,0,canvas.width,canvas.height)
  const pixels=new Uint32Array(frame.data.buffer)
  const graph=name==='graph'
  const floor=name==='tables'?pixels.slice():null
  const background=new Set()
  if(graph)background.add(pixels[40*canvas.width+104])
  else if(name==='tag'){
   // Only the original blue stripes below the wooden label.
   for(let y=16;y<24;y++)background.add(pixels[y*canvas.width])
  }else if(name==='case'){
   for(let y=0;y<8;y++)for(let x=0;x<8;x++)background.add(pixels[y*canvas.width+x])
  }
  for(let i=0;i<pixels.length;i++){
   const x=i%canvas.width
   if(name==='tables'){
    // Each lobby frame is six tiles wide. Compare against the unobstructed
    // floor on the left at the same tile phase, leaving NPC colors intact.
    const local=x%96
    const y=Math.floor(i/canvas.width)
    if(y<8||y>=56||local<24||local>=72||pixels[i]===floor[i-local+local%16])pixels[i]=0
   }else if(background.has(pixels[i])||(graph&&(x<100||x>=212)))pixels[i]=0
  }
  if(name==='tables'){
   ctx.clearRect(0,0,canvas.width,canvas.height)
   // The four-seat table also has an opponent above it.
   for(let col=0;col<4;col++)ctx.putImageData(frame,0,col===2?0:-8,col*96,0,96,64)
  }else ctx.putImageData(frame,0,0)
  host.style.setProperty('--berry-'+name,'url('+canvas.toDataURL()+')')
 }))
}

export function createBerryDex(launcher,berryAreas,jump,drawAreas,worldAreas,trail,selectSound,slidePocket,bindKeys){
 const d=document.createElement('dialog')
 d.id='berry-dex'
 d.setAttribute('aria-label','Berry Dex')
 document.body.append(d)
 d.innerHTML=`
 <div class="berry-tabs app-bar"><strong class="app-title">BERRY DEX</strong>
  <div class="pocket" role="group" aria-label="Berry Dex pockets">
   <button aria-label="Previous pocket"></button><div class="pocket-label" aria-live="polite"></div><button aria-label="Next pocket"></button>
   <div class="pocket-dots"><button aria-label="Berry Tag"></button><button aria-label="Grow and Find"></button><button aria-label="Blender"></button><button aria-label="Pokéblock Case"></button></div><i hidden></i>
  </div>
  <button class="berry-close" aria-label="Back from Berry Dex"><i class="key key-b"></i>Back</button>
 </div>
 <div class="berry-body">
  <button class="open-list" aria-expanded="false"></button>
  <aside><button class="find"><i class="key key-select"></i>Search</button>
   <input hidden type="search" aria-label="Search berries" placeholder="Find a Berry">
   <button class="roll up" aria-label="Previous berry"></button>
   <div class="berry-list"></div><button class="roll down" aria-label="Next berry"></button>
  </aside><section></section>
 </div>`
 const q=s=>d.querySelector(s),list=q('.berry-list'),search=q('input'),panel=q('section')
 const pocket=q('.pocket'),label=q('.pocket-label'),picker=q('.open-list')
 const [prev,next,...dots]=pocket.querySelectorAll('button')
 const titles=['BERRY TAG','GROW & FIND','BLENDER','BLOCK CASE']
 const collection=readCase()
 let layers
 let data,index=0,page=0,recipe=[],rpm=100,atlas,calculator=false,team=0,stop,selected=0,stored=true
 const compact=matchMedia('(max-width:680px)')
 const isCalc=()=>page===3&&calculator
 function setList(on){
  d.classList.toggle('choosing',on&&compact.matches)
  picker.setAttribute('aria-expanded',String(on&&compact.matches))
  if(on)center()
 }
 function toggleSearch(on){
  search.hidden=!on
  q('.find').hidden=on
  if(on){setList(true);search.focus();search.select()}
  else{search.value='';catalog();center()}
 }
 q('.find').onclick=()=>toggleSearch(true)
 picker.onclick=()=>setList(!d.classList.contains('choosing'))
 function catalog(){
  if(!data)return
  list.replaceChildren()
  data.forEach((b,i)=>{
   if(!(number(i)+' '+b.name+' Berry').toLowerCase().includes(search.value.trim().toLowerCase()))return
   const btn=document.createElement('button')
   btn.innerHTML='<span>'+number(i)+'</span>'+icon(i)+b.name.toUpperCase()
   btn.dataset.index=i
   btn.onclick=()=>{
    if(isCalc()&&recipe.length<4)recipe.push(i)
    setList(false)
    chooseBerry(i)
   }
   list.append(btn)
  })
  if(!list.children.length)list.textContent='No matches'
  mark()
 }
 function chooseBerry(i){
  const before=index,old=q('.tag-art')
  index=i
  draw()
  center()
  if(before!==i&&old&&page===0&&!reduced()){
   const fresh=q('.tag-art'),dir=i>before?1:-1
   const options={duration:16*1000/59.7275,easing:'steps(16)'}
   old.setAttribute('aria-hidden','true')
   old.classList.add('departing')
   fresh.parentNode.append(old)
   old.animate([{transform:'none'},{transform:'translateY('+(-dir*100)+'%)'}],options).onfinish=()=>old.remove()
   fresh.animate([{transform:'translateY('+dir*100+'%)'},{transform:'none'}],options)
  }
 }
 function center(){
  const item=list.querySelector('[aria-pressed=true]')
  if(item)list.scrollTop=item.offsetTop-(list.clientHeight-item.offsetHeight)/2
 }
 function mark(){
  for(const btn of list.children){
   btn.setAttribute('aria-pressed',String(+btn.dataset.index===index))
   btn.disabled=isCalc()&&recipe.length===4
   btn.tabIndex=+btn.dataset.index===index?0:-1
  }
  if(list.firstElementChild&&!list.querySelector('[tabindex="0"]'))list.firstElementChild.tabIndex=0
  if(data)picker.innerHTML=icon(index)+(isCalc()?'Add Berry':data[index].name+' Berry')+' ▾'
 }
 function stepBerry(delta){
  const buttons=[...list.children]
  const pos=buttons.findIndex(btn=>+btn.dataset.index===index)
  const item=buttons[Math.max(0,Math.min(buttons.length-1,pos+delta))]
  if(!item||item.disabled)return
  if(isCalc()){
   const focused=buttons.indexOf(document.activeElement)
   buttons[Math.max(0,Math.min(buttons.length-1,(focused<0?pos:focused)+delta))]?.focus()
   return
  }
  const inList=list.contains(document.activeElement)
  chooseBerry(+item.dataset.index)
  if(inList)item.focus({preventScroll:true})
 }
 q('.up').onclick=()=>stepBerry(-1)
 q('.down').onclick=()=>stepBerry(1)
 search.oninput=()=>{
  catalog()
  const first=list.firstElementChild
  if(first&&!isCalc())chooseBerry(+first.dataset.index)
 }
 search.onkeydown=e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return
  if(e.key==='ArrowDown'||e.key==='Enter'){
   e.preventDefault()
   const first=list.firstElementChild
   if(e.key==='Enter'&&first){first.click();toggleSearch(false)}
   else first?.focus()
  }
 }
 function paintPocket(){
  dots.forEach((dot,i)=>dot.setAttribute('aria-pressed',String(i===page)))
  label.textContent=titles[page]
 }
 function draw(){
  if(d.open){
   const selected=index,pocketIndex=page,query=search.value,calc=calculator
   trail.record('berries',()=>{
    d.showModal()
    index=selected
    page=pocketIndex
    calculator=calc
    search.value=query
    catalog()
    draw()
    center()
   },{replace:true})
  }
  cleanup()
  mark()
  paintPocket()
  d.dataset.page=isCalc()?'calc':['tag','grow','blend','case'][page]
  panel.scrollTop=0
  if(page===3)return calculator?calculatorScreen():showCase()
  if(page===2)return setup()
  const b=data[index]
  if(page===1)return grow(b)
  panel.innerHTML=`<div class="tag-window"><div class="tag-art">
   <span>BERRY TAG</span>${icon(index)}<strong>No. ${number(index)}　${b.name.toUpperCase()}</strong>
   <div>SIZE /　${b.size?(b.size/10).toFixed(1)+' cm':'???'}<br>FIRM /　${b.size?b.firmness:'???'}</div>
   <p>${b.description}</p>
   ${b.flavors.map((v,i)=>v?'<i aria-hidden="true" class="flavor-circle" style="left:'+(32+40*i)/2.4+'%"></i>':'').join('')}
  </div></div><div class="profile">${graph(tastes,b.flavors)}
   <div class="notes"><b>Smoothness　${b.smoothness}</b><span>Lower smoothness adds less sheen.</span>
   <button class="action game-action" aria-keyshortcuts="A"><i class="key key-a" aria-hidden="true"></i>Blend this Berry</button></div></div>
   <div class="say">${b.effect}</div>`
  q('.notes button').onclick=()=>navigate(2)
 }
 async function geography(){
  const image=new Image()
  image.src='/pokedex/area_glow.png'
  const [geo]=await Promise.all([fetch('/berries/areas.json').then(r=>r.json()),image.decode()])
  return {...geo,area_glow:image}
 }
 function grow(b){
  const n=index+1
  const sites=berryAreas.filter(p=>p.title===b.name+' Berry')
  const gifts=n<=8?['Route104','Route123']:n<=10?['Route123']:n<=15?['Route120']:n<=20?['Route114']:n<=30?['Route123','SootopolisCity']:n<=35?['Route123']:n===41||n===42?['BattleFrontier']:[]
  for(const file of gifts){
   const a=worldAreas.find(a=>a.file===file)
   if(a&&!sites.some(site=>site.a===a))sites.push({a,label:a.name,gift:true})
  }
  panel.innerHTML=`<div class="grow-top"><div class="berry-name">${icon(index)}${b.name} Berry　${b.minYield}–${b.maxYield} per harvest</div>
   <div class="stages">${Array.from({length:5},(_,i)=>'<div><i style="--row:'+index*100/42+'%;--col:'+i*100/9+'%"></i><span>'+i*b.stageDuration+' h</span></div>').join('')}</div>
   <div class="say">Water at each stage to improve the yield. ${source(n)}</div></div>`
  if(!sites.length){panel.insertAdjacentHTML('beforeend','<div class="window">No field location in Emerald.</div>');return}
  panel.insertAdjacentHTML('beforeend','<div class="grow-map"><div class="berry-map"><canvas width="240" height="144" aria-label="Berry locations in Hoenn"></canvas><div></div></div><div class="berry-routes"></div></div>')
  const canvas=q('.berry-map canvas'),spots=q('.berry-map div')
  function go(site){d.close();jump(site)}
  const routes=q('.berry-routes')
  for(const site of sites){
   const link=document.createElement('a')
   link.href='#'+site.a.file
   link.textContent=site.label+(site.gift?' (gift)':'')
   link.onclick=e=>{e.preventDefault();go(site)}
   routes.append(link)
  }
  atlas??=geography()
  atlas.then(geo=>{
   if(!canvas.isConnected)return
   const rows=sites.map(({a,label})=>({target:a.file,place:label,cells:geo.routes[a.file]}))
   drawAreas(canvas,spots,rows,geo,geo.glow)
   for(const link of spots.children){
    const file=link.hash.slice(1)
    link.onclick=e=>{e.preventDefault();go(sites.find(s=>s.a.file===file))}
   }
  }).catch(()=>{
   atlas=null
   if(canvas.isConnected)canvas.parentNode.replaceWith('Map unavailable. Select an area below.')
  })
 }
 function cleanup(){
  stop?.()
  stop=null
  d.classList.remove('in-round','in-results')
  pocket.inert=false
 }
 d.addEventListener('close',cleanup)
 function setup(){
  const players=lineup(index,team)
  panel.innerHTML=`<div class="hall"><div class="berry-name">${icon(index)}${data[index].name} Berry</div>
   <div class="party">${['2 players','3 players','4 players','Blend Master'].map((name,i)=>'<button aria-pressed="'+(i===team)+'"><i style="background-position:'+i*100/3+'% 0"></i>'+name+'</button>').join('')}</div></div>
   <div class="blend-details"><div class="roster">${players.map(p=>'<div>'+icon(p.berry)+'<span>'+p.name+'</span>'+data[p.berry].name+'</div>').join('')}</div>
   <div class="say">Blend with ${players.slice(1).map(p=>p.name).join(', ')}? Press A or tap the dial when the needle reaches your ${team===2?'upper left':'upper right'} arrow.</div>
   <div class="controls"><button class="action begin game-action" aria-keyshortcuts="A"><i class="key key-a" aria-hidden="true"></i>Start blending</button><button class="calc-open">Calculator</button></div></div>`
  panel.querySelectorAll('.party button').forEach((btn,i)=>btn.onclick=()=>{team=i;draw();panel.querySelectorAll('.party button')[i].focus({preventScroll:true})})
  q('.calc-open').onclick=()=>navigate(3,true)
  if(pocket.contains(document.activeElement))q('.begin').focus({preventScroll:true})
  q('.begin').onclick=()=>{
   d.classList.add('in-round')
   pocket.inert=true
   panel.scrollTop=0
   stop=play(panel,new Round(index,team),results,draw)
  }
 }
 function results(r){
  cleanup()
  const block=blend(r.players.map(p=>data[p.berry]),r.peak/100,r.random())
  collection.unshift({...block,ids:r.players.map(p=>p.berry),rpm:r.peak/100})
  selected=0
  try{localStorage.setItem(caseKey,JSON.stringify(collection));stored=true}catch{stored=false}
  const points=p=>p.scores[0]*1000000+p.scores[1]*1000-p.scores[2]
  const order=[...r.players].sort((a,b)=>points(b)-points(a))
  d.classList.add('in-results')
  panel.innerHTML=`<div class="rank-frame panel"><div>RANKING</div>
   <table class="rank"><thead><tr><th>Place</th><th>Player</th><th>Best</th><th>Good</th><th>Miss</th></tr></thead><tbody>
   ${order.map((p,i)=>'<tr><td>'+(i+1)+'</td><td>'+p.name+'</td>'+p.scores.map(n=>'<td>'+n+'</td>').join('')+'</tr>').join('')}
   </tbody></table><button class="action">Results of blending</button></div>`
  panel.scrollTop=0
  const btn=q('.rank-frame button')
  btn.focus()
  btn.onclick=()=>{
   panel.innerHTML=`<div class="rank-frame panel">RESULTS OF BLENDING
    ${r.players.map(p=>'<div class="berry-name">'+p.name+icon(p.berry)+data[p.berry].name+' Berry</div>').join('')}
    <div>Peak ${(r.peak/100).toFixed(2)} RPM　Time ${(r.time/60).toFixed(1)} s</div></div>
    <div class="say">${blockIcon(block.id)} ${block.color} Pokéblock made! Lv. ${block.level}　Feel ${block.feel}. ${stored?'Saved in your Case.':'Storage unavailable. Kept for this session.'}</div>
    <div class="controls"><button class="action">Open Case</button><button class="game-action" aria-keyshortcuts="A"><i class="key key-a" aria-hidden="true"></i>Play again</button></div>`
   const open=q('.controls button')
   open.onclick=()=>navigate(3)
   const again=q('.controls button:last-child')
   again.onclick=draw
   again.focus()
  }
 }
 function showCase(){
  const b=collection[selected]
  panel.innerHTML=`<div class="case-art"><h2>POKéBLOCKS</h2><i class="device"></i>
   <div class="case-list" aria-label="Saved Pokéblocks"></div>
   <div class="case-stats">${b?blockIcon(b.id)+' Lv. '+Math.max(...b.values) :'Empty'}</div><span class="case-feel">${b?b.feel:'-'}</span></div>
   ${b?'<div class="profile">'+graph(conditions,b.values)+'<div class="notes"><b>'+b.rpm.toFixed(2)+' RPM</b>'+b.ids.map(i=>data[i].name).join(' + ')+'</div></div>':''}
   <div class="say">${!stored?'Storage unavailable. Blocks last for this session.':b?'Saved on this browser. The graph shows gains before nature and limits.':'Finish a blend to keep your first Pokéblock here.'}</div>
   <div class="controls"><button class="game-action" aria-keyshortcuts="A"><i class="key key-a" aria-hidden="true"></i>Play</button><button class="action">Calculator</button></div>`
  const list=q('.case-list')
  collection.forEach((v,i)=>{
   const btn=document.createElement('button')
   btn.setAttribute('aria-pressed',String(i===selected))
   btn.innerHTML=blockIcon(v.id)+colors[v.id-1]+'<small>Lv. '+Math.max(...v.values)+'</small>'
   btn.onclick=()=>{selected=i;draw();q('.case-list [aria-pressed=true]').focus({preventScroll:true})}
   list.append(btn)
  })
  if(b)list.scrollTop=list.children[selected].offsetTop-(list.clientHeight-list.children[selected].offsetHeight)/2
  q('.controls button').onclick=()=>navigate(2)
  q('.controls button:last-child').onclick=()=>{
   if(b){recipe=[...b.ids];rpm=b.rpm}
   navigate(3,true)
  }
 }
 function calculatorScreen(){
  panel.innerHTML='<div class="berry-tip">Choose 2–4 Berries. Tap a filled slot to remove it.</div><div class="machine"><img alt="" src="/berries/disc.png"><output></output>'+
   Array.from({length:4},(_,j)=>recipe[j]===undefined?'<button disabled>—</button>':'<button aria-label="Remove '+data[recipe[j]].name+'">'+icon(recipe[j])+data[recipe[j]].name+'</button>').join('')+
   '</div><div class="controls"><label>Peak RPM <input type="number" step=".01" min="0" max="655.35" required value="'+rpm+'"></label><button>Clear</button><button class="action game-action" aria-keyshortcuts="A"><i class="key key-a" aria-hidden="true"></i>Blend</button></div><div class="result" aria-live="polite"></div>'
  panel.querySelectorAll('.machine button').forEach((btn,i)=>btn.onclick=()=>{recipe.splice(i,1);draw()})
  const input=q('.controls input'),result=q('.result'),start=q('.controls .action'),disc=q('.machine img')
  function ready(){
   start.disabled=!input.checkValidity()||recipe.length<2
   if(!input.checkValidity()){q('.machine output').textContent='—';result.textContent='Enter 0 to 655.35 RPM, with up to two decimals.';return}
   rpm=input.valueAsNumber
   q('.machine output').textContent=rpm.toFixed(2)
   result.innerHTML='<div class="berry-tip">'+(recipe.length<2?'Add '+(2-recipe.length)+' more '+(recipe.length?'Berry':'Berries')+' to begin.':recipe.map(i=>data[i].name).join(' + '))+'</div>'
  }
  const back=document.createElement('button')
  back.textContent='Case'
  back.onclick=()=>navigate(3)
  q('.controls').append(back)
  input.oninput=ready
  q('.controls button').onclick=()=>{recipe=[];draw()}
  start.onclick=()=>{
   const r=blend(recipe.map(i=>data[i]),rpm)
   if(rpm&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    disc.getAnimations().forEach(a=>a.cancel())
    disc.animate([{transform:'rotate(0turn)'},{transform:'rotate(-'+rpm/40+'turn)'}],{duration:1500,fill:'forwards'})
   }
   result.innerHTML='<div class="berry-name"><i style="background-position:'+(r.id-1)*100/13+'% 0"></i>'+r.color+' Pokéblock　Lv. '+r.level+'　Feel '+r.feel+'</div>'+graph(conditions,r.values)+'<div class="berry-tip">'+(r.id===12?'Black blocks roll three random flavors. Blend again to reroll.':'Base gains before nature and limits. Feel adds sheen.')+'</div>'
   if(result.offsetHeight>panel.clientHeight/2)result.scrollIntoView({block:'nearest'})
  }
  ready()
 }
 function navigate(to,calc=false,dir=to>page?1:-1){
  if(!data||d.classList.contains('in-round'))return
  const old=page
  page=to
  calculator=calc
  setList(false)
  toggleSearch(false)
  draw()
  center()
  if(reduced()||old===page)return
  const duration=16*1000/59.7275
  slidePocket(label,q('.pocket i'),titles[old],titles[page],dir)
  panel.animate([{clipPath:'inset(0 0 100% 0)'},{clipPath:'inset(0)'}],{duration,easing:'steps(16)'})
 }
 function switchPocket(dir){navigate((page+dir+4)%4,false,dir)}
 prev.onclick=()=>switchPocket(-1)
 next.onclick=()=>switchPocket(1)
 dots.forEach((btn,i)=>btn.onclick=()=>navigate(i))
 function back(){
  if(d.classList.contains('in-round'))return q('.controls button:last-child').click()
  if(!search.hidden){toggleSearch(false);q('.find').focus();return}
  if(d.classList.contains('choosing'))return setList(false)
  if(d.classList.contains('in-results'))return draw()
  if(isCalc())return navigate(3)
  d.close()
 }
 d.addEventListener('cancel',e=>{e.preventDefault();back()})
 q('.berry-close').onclick=back
 d.addEventListener('click',e=>{
  if(!d.classList.contains('in-round')&&e.target.closest('button,a'))selectSound()
 },true)
 bindKeys(d,e=>{
  if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||!data)return
  const key=e.key.toLowerCase()
  if(e.target.matches('input')&&key!=='escape')return
  if(key==='escape'||key==='b'){
   e.preventDefault()
   if(!e.repeat){selectSound();back()}
   return
  }
  if(d.classList.contains('in-round')){
   if(key==='a'||key===' '){
    e.preventDefault()
    if(!e.repeat)q('.controls .action').click()
   }
   return
  }
  if(key==='arrowleft'||key==='arrowright'){
   e.preventDefault()
   selectSound()
   switchPocket(key==='arrowleft'?-1:1)
  }else if(['arrowup','arrowdown'].includes(key)){
   e.preventDefault()
   const dir=key==='arrowup'?-1:1
   if(page===3&&!calculator){
    const target=q('.case-list')?.children[selected+dir]
    target?.click()
   }else if(!d.classList.contains('in-results')){
    selectSound()
    stepBerry(dir)
   }
  }else if((key==='s'||key==='select')&&(page!==3||calculator)){
   e.preventDefault()
   toggleSearch(true)
  }else if(key==='a'||(key==='enter'&&!e.target.closest('a,button'))){
   e.preventDefault()
   if(e.repeat)return
   const focused=e.target.closest('button,a[href]')
   if(focused&&(!list.contains(focused)||isCalc()||d.classList.contains('choosing')))return focused.click()
   if(d.classList.contains('choosing'))return list.querySelector('[aria-pressed=true]')?.click()
   const playButton=q('section .game-action')
   if(playButton)return (e.target.closest('.controls button')||playButton).click()
   const action=d.classList.contains('in-results')?q('section .action'):isCalc()?q('.controls .action'):q('.notes button,.berry-routes a,.begin,.controls .action')
   action?.click()
  }
 })
 let gesture
 d.addEventListener('pointerdown',e=>{
  gesture=null
  if(!e.isPrimary||e.button!==0||d.classList.contains('in-round')||e.target.closest('aside,input,a,.berry-close,.berry-body button,.berry-map,.case-list'))return
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY}
  e.target.setPointerCapture(e.pointerId)
 })
 d.addEventListener('pointercancel',()=>gesture=null)
 d.addEventListener('pointerup',e=>{
  if(!gesture||gesture.id!==e.pointerId)return
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y
  gesture=null
  if(Math.abs(dx)>=36&&Math.abs(dx)>Math.abs(dy)*1.5)switchPocket(dx<0?1:-1)
  else if(page===0&&Math.abs(dy)>=36&&Math.abs(dy)>Math.abs(dx)*1.5&&!e.target.closest('.pocket'))stepBerry(dy<0?1:-1)
  else return
  selectSound()
  const cancel=event=>{event.preventDefault();event.stopPropagation()}
  d.addEventListener('click',cancel,{once:true,capture:true})
  setTimeout(()=>d.removeEventListener('click',cancel,true),0)
 })
 async function open(title,showCase=false){
  if(!d.open)d.showModal()
  layers??=menuLayers(d).catch(()=>{layers=null})
  selectSound()
  if(!data){
   panel.textContent='Loading Berry Tags…'
   try{
    const response=await fetch('/berries/entries.json')
    if(!response.ok)throw Error()
    data=await response.json()
   }catch{panel.textContent='Could not load Berry Tags. Close and reopen to retry.';return}
  }
  if(showCase){page=3;calculator=false}
  else if(title){index=Math.max(0,data.findIndex(b=>b.name+' Berry'===title));page=0;calculator=false}
  setList(false)
  toggleSearch(false)
  draw()
  center()
 }
 trail.mount(q('.berry-tabs'),q('.berry-close'))
 d.addEventListener('close',()=>trail.closed('berries'))
 launcher.onclick=()=>open()
 return {open,get active(){return d.open}}
}
