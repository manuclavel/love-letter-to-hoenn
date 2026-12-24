// Shared menu pass
import {bindKeys,placeLabel,trail,menuSwipe,selectSound} from '/emerald.js'

// An overlay keeps the map camera and the active Web Audio graph alive.
import {createMoves} from '/moves.js'
const pages=['info','area','cry','size']
const pad=n=>String(n).padStart(3,'0')
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/♀/g,'f').replace(/♂/g,'m').replace(/[^a-z0-9]/g,'')
const url=(id,tab)=>'#pokedex/'+pad(id)+'/'+tab
const element=(tag,cls,text)=>{
 const node=document.createElement(tag)
 node.className=cls
 if(text)node.textContent=text
 return node
}
const markup=`
<div class="dex-caption app-bar"><strong class="dex-heading app-title">POKéDEX</strong><button id="dex-back" aria-label="Back"><i class="key key-b"></i>Back</button></div>
<div class="dex-body">
 <div class="dex-controls">
  <button id="dex-find-toggle" aria-expanded="false" aria-controls="dex-tools"><i class="key key-select"></i><span>Search</span></button>
  <div id="dex-tools" class="window" hidden><div class="dex-find"><input id="dex-search" type="search" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="Search Pokémon by name or number" placeholder="Name or number"><button id="dex-clear" aria-label="Clear search" hidden>×</button></div>
  <div class="dex-filters">
   <select id="dex-region" aria-label="Pokédex region"><option value="national">National</option><option value="hoenn">Hoenn</option></select>
   <select id="dex-sort" aria-label="Pokédex order"><option value="number">Number</option><option value="name">Name</option><option value="height">Tallest</option><option value="weight">Heaviest</option></select>
  </div>
  </div>
 </div>
 <button id="dex-picker" aria-expanded="false" aria-controls="dex-list"></button>
 <div class="dex-catalog">
  <div id="dex-list" aria-label="Pokémon" role="listbox"><div class="dex-reel" role="presentation"></div></div>
  <input id="dex-scroll" class="directory-slider" type="range" min="0" max="0" value="0" aria-label="Pokémon list position">
  <div id="dex-empty" hidden>No matching Pokémon.</div>
 </div>
 <div class="dex-entry"><div class="window dex-missing" role="status" hidden>No matches. Try a different name or number.</div>
  <div class="dex-tabs">
   <div role="tablist" aria-label="Pokédex screens">
    <button id="dex-tab-info" role="tab" aria-label="Info" aria-controls="dex-info">INFO</button>
    <button id="dex-tab-area" role="tab" aria-label="Area" aria-controls="dex-area"></button>
    <button id="dex-tab-cry" role="tab" aria-label="Cry" aria-controls="dex-cry"></button>
    <button id="dex-tab-size" role="tab" aria-label="Size" aria-controls="dex-size"></button>
   </div>
   <button id="dex-close" aria-label="Close Pokédex" title="Back to the map (Esc)"></button>
  </div>
  <section id="dex-info" role="tabpanel" aria-labelledby="dex-tab-info">
   <div id="dex-front" class="dex-art" role="img"></div>
   <button id="dex-shiny" aria-label="Shiny" title="Toggle Shiny" aria-pressed="false"></button>
   <div id="dex-types"></div>
   <div id="dex-number"></div><h2 id="dex-name"></h2>
   <div id="dex-category"></div>
   <div class="dex-measure dex-ht"><abbr title="Height">HT</abbr><span id="dex-height"></span></div>
   <div class="dex-measure dex-wt"><abbr title="Weight">WT</abbr><span id="dex-weight"></span></div>
   <div id="dex-print" class="dex-art" role="img"></div>
   <div id="dex-description"></div>
  </section>
  <section id="dex-area" role="tabpanel" aria-labelledby="dex-tab-area" hidden>
   <div class="dex-region">
    <div class="dex-map-slot"><div id="dex-map">
     <canvas width="240" height="144" aria-label="Hoenn habitats"></canvas>
     <div id="dex-spots"></div>
     <img id="dex-unknown" src="/pokedex/area_unknown.png" alt="Area unknown" hidden>
    </div></div>
    <div id="dex-odds" hidden>Chance per encounter with the listed method.</div>
   </div>
   <div id="dex-places" class="window" tabindex="0" aria-label="Where to catch this Pokémon"></div>
  </section>
  <section id="dex-cry" role="tabpanel" aria-labelledby="dex-tab-cry" hidden>
   <div id="dex-cry-art" class="dex-art" aria-hidden="true"></div>
   <div id="dex-cry-title">CRY OF<br><span></span></div>
   <canvas width="240" height="144" aria-hidden="true"></canvas>
   <button id="dex-listen" class="game-action" type="button" aria-keyshortcuts="A" aria-pressed="false"><i class="key key-a" aria-hidden="true"></i>Play</button>
   <span id="dex-cry-error" role="status"></span>
  </section>
  <section id="dex-size" role="tabpanel" aria-labelledby="dex-tab-size" hidden>
   <canvas width="240" height="144" role="img"></canvas>
   <button id="dex-trainer" aria-label="Switch trainer"></button>
  </section>
  <span id="dex-current" aria-live="polite"></span>
 </div>
</div>`

function cell(node,id){
 // Packed sheets contain 16 columns by 25 rows, in National order.
 node.style.backgroundPosition=((id-1)%16*100/15)+'% '+(Math.floor((id-1)/16)*100/24)+'%'
}

function drawSize(canvas,mon,trainer,images){
 const ctx=canvas.getContext('2d')
 ctx.clearRect(0,0,240,144)
 ctx.imageSmoothingEnabled=false
 const stamp=(sheet,idx,x,scale,offset)=>{
  const w=Math.round(64*256/scale)
  ctx.drawImage(images[sheet],idx%16*64,Math.floor(idx/16)*64,64,64,
   Math.round(x-w/2),Math.round(40+offset-w/2),w,w)
 }
 stamp('fronts',mon.id-1,88,mon.pokemonScale,mon.pokemonOffset)
 stamp(trainer,0,152,mon.trainerScale,mon.trainerOffset)
 canvas.setAttribute('aria-label',mon.name+' compared with '+trainer)
}

// As in BuildAreaGlowTilemap, neighbors of a full tile receive direction
// bits. Emerald's lookup selects the precise edge or corner from the sheet.
function mapLink(row){
 if(row.method==='Moving cave')return '#'+row.place.replace(' ','')+'@'+row.target
 return '#'+row.target
}
// Event islands have no Emerald region cells. Project the custom placements
// in data/islands.json onto the schematic map, using the same pin for both floors.
const atlasIslandCells={MewForest:[19,0],BirthIsland:[23,3],NavelRock_Top:[24,12],NavelRock_Bottom:[24,12]}

// Only wild encounter tables and scripted battles can lead to a catch.
const catchMethods=new Set(['Static encounter','Event','TV outbreak','Moving cave','Devon Scope','Roaming'])

export function drawAreas(canvas,spots,rows,images,glow){
 const ctx=canvas.getContext('2d')
 ctx.clearRect(0,0,240,144)
 const flags=new Uint16Array(30*18),pins=new Map(),links=new Map()
 for(const row of rows){
  const cells=row.cells||[]
  if(!cells.length)continue
  if(row.marker){
   const xy=[0,1].map(i=>4*(Math.min(...cells.map(c=>c[i]))+Math.max(...cells.map(c=>c[i]))))
   pins.set(xy.join(','),xy)
  }
  for(const [x,y] of cells){
   const index=(y+1)*30+x+1
   // The entrance and interior can share a cell. Prefer the special
   // encounter's destination while retaining both links in the list.
   const prior=links.get(index)
   if(row.target&&(!prior||(row.special&&!prior.special)||(row.marker&&!prior.marker&&!prior.special)))links.set(index,row)
   if(row.marker)continue
   flags[index]=256
   for(const [diff,bit] of [[1,1],[-1,2],[30,4],[-30,8],[-31,16],[29,32],[-29,64],[31,128]])
    flags[index+diff]|=bit
  }
 }
 flags.forEach((v,i)=>{
  if(!v)return
  const tile=v>=256?16:glow[v]
  ctx.drawImage(images.area_glow,tile%4*8,Math.floor(tile/4)*8,8,8,i%30*8,Math.floor(i/30)*8,8,8)
 })
 for(const [x,y] of pins.values())ctx.drawImage(images.area_marker,x+4,y+4)
 // Repeated cells have an equivalent, named link in the keyboard-accessible list.
 spots.replaceChildren()
 for(const [index,row] of links){
  const link=element('a',row.marker?'dex-spot pin':'dex-spot')
  link.style.left=index%30/30*100+'%'
  link.style.top=Math.floor(index/30)/18*100+'%'
  link.href=mapLink(row)
  link.title=placeLabel(row.place)
  link.tabIndex=-1
  link.setAttribute('aria-hidden','true')
  spots.append(link)
 }
 return links.size||pins.size||flags.some(Boolean)
}

function destination(row){
 const title=placeLabel(row.place)+(row.via?' via '+row.via:'')
 const link=element(row.target?'a':'strong','dex-place',title)
 if(row.target)link.href=mapLink(row)
 return link
}

function wildTable(rows){
 const table=element('table','dex-encounters')
 table.setAttribute('aria-label','Wild encounters')
 const header=table.createTHead().insertRow()
 for(const label of ['Method','Level','Chance']){
  const cell=element('th','',label)
  cell.scope='col'
  header.append(cell)
 }
 const groups=new Map()
 for(const row of rows){
  const key=JSON.stringify([row.place,row.target,row.via])
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(row)
 }
 for(const group of groups.values()){
  const body=table.createTBody()
  const heading=element('th','')
  heading.scope='rowgroup'
  heading.colSpan=3
  heading.append(destination(group[0]))
  body.insertRow().append(heading)
  const sharedNote=group.every(row=>row.note===group[0].note)
  for(const row of group){
   const line=body.insertRow()
   const method=element('th','',row.method)
   method.scope='row'
   line.append(method)
   const level=line.insertCell()
   level.textContent='Lv. '+row.level
   if(String(row.level).length>12)level.className='dex-levels'
   const chance=line.insertCell()
   chance.textContent=row.chance
   const percent=parseFloat(row.chance)
   if(Number.isFinite(percent))chance.style.setProperty('--chance',Math.min(100,Math.max(0,percent))+'%')
   if(row.note&&(!sharedNote||row===group.at(-1))){
    const note=body.insertRow().insertCell()
    note.colSpan=3
    note.append(element('div','dex-note',row.note))
   }
  }
 }
 return table
}

async function load(){
 const names=['needle','cry','play','fronts','icons','footprints','may','brendan','area_marker','area_glow','area_unknown','info','size','tabs','title','region']
 const images={}
 const [data]=await Promise.all([
  fetch('/pokedex/entries.json').then(response=>{
   if(!response.ok)throw Error('Missing Pokédex')
   return response.json()
  }),
  ...names.map(name=>{
   const image=images[name]=new Image()
   image.src='/pokedex/'+name+'.png'
   return image.decode()
  })
 ])
 return {...data,images}
}

export function createPokedex(launcher){
 const dialog=element('dialog','pokedex')
 dialog.setAttribute('aria-label','National Pokédex')
 document.body.append(dialog)
 const $=id=>dialog.querySelector('#dex-'+id)
 let ready,model,selected,results=[],tab='info',trainer='may'
 let opening=false
 const active=()=>dialog.open
 const moveBook=createMoves(dialog)
 const number=mon=>$('region').value==='hoenn'?mon.hoenn:mon.id
 const buttons=new Map()

 // The music context can be suspended independently. Fetch only the
 // selected cry on an explicit Play, never while scrolling the list.
 let voice,source,request=0,frame
 const packs=new Map()
 async function clipBytes([name,start,end]){
  if(!packs.has(name)){
   packs.set(name,fetch('/pokedex/'+name).then(res=>{
    if(!res.ok)throw Error('Missing cry')
    return res.arrayBuffer()
   }).catch(error=>{packs.delete(name);throw error}))
  }
  // decodeAudioData takes ownership of its ArrayBuffer.
  return (await packs.get(name)).slice(start,end)
 }
 function stopCry(){
  request++
  cancelAnimationFrame(frame)
  if(source)window.dispatchEvent(new Event('cry-end'))
  source?.stop()
  source=null
  $('listen')?.setAttribute('aria-pressed','false')
  if(model&&$('cry-error')){
   $('cry-error').textContent=''
   if(tab==='cry')drawCry()
  }
 }
 function drawCry(buffer,elapsed=0){
  const g=$('cry').querySelector('canvas').getContext('2d')
  g.imageSmoothingEnabled=false
  g.clearRect(0,0,240,144)
  const data=buffer?.getChannelData(0)
  // Two columns per Emerald display frame. The trace and meter are
  // driven by the decoded signal, independent of browser frame rate.
  const rate=2*59.7275,end=Math.floor(elapsed*rate)
  let last=28,peak=0
  for(let x=0;x<240;x++){
   const index=end-239+x
   let amp=0
   if(data&&index>=0){
    const from=Math.floor(index*buffer.sampleRate/rate)
    const to=Math.min(data.length,Math.floor((index+1)*buffer.sampleRate/rate))
    for(let i=from;i<to;i++)if(Math.abs(data[i])>Math.abs(amp))amp=data[i]
   }
   if(x>227)peak=Math.max(peak,Math.abs(amp)*(x-227)/12)
   const y=Math.min(55,Math.max(0,Math.floor((amp*127+127)/4.5)))
   g.fillStyle='#fff'
   g.fillRect(x,80+Math.min(last,y),1,Math.abs(last-y)+1)
   last=y
  }
  g.save()
  g.translate(184,64)
  g.rotate(-Math.PI/4+Math.min(1,peak*1.6)*Math.PI/2)
  g.drawImage(model.images.needle,-32,-56)
  g.restore()
 }
 async function playCry(){
  stopCry()
  const token=request,mon=selected
  try{
   voice??=new AudioContext()
   await voice.resume()
   const clip=await voice.decodeAudioData(await clipBytes(mon.cry))
   if(token!==request)return
   const gain=voice.createGain()
   gain.gain.value=Number(document.getElementById('volume')?.value??.45)
   source=voice.createBufferSource()
   source.buffer=clip
   source.connect(gain).connect(voice.destination)
   $('listen').setAttribute('aria-pressed','true')
   const start=voice.currentTime
   source.onended=()=>{
    if(token!==request)return
    window.dispatchEvent(new Event('cry-end'))
    source=null
    $('listen').setAttribute('aria-pressed','false')
    cancelAnimationFrame(frame)
    drawCry(clip,clip.duration+.12)
   }
   source.start(start)
   window.dispatchEvent(new Event('cry-start'))
   if(matchMedia('(prefers-reduced-motion: reduce)').matches)drawCry(clip,clip.duration)
   else{
    const tick=()=>{
     drawCry(clip,voice.currentTime-start)
     frame=requestAnimationFrame(tick)
    }
    tick()
   }
  }catch{
   if(token===request){
    stopCry()
    $('cry-error').textContent='Cry unavailable. Try again.'
   }
  }
 }
 function updateEntry(mon){
  if(mon!==selected){if(selected&&active())selectSound('dex_scroll');stopCry()}
  const old=buttons.get(selected?.id)
  const button=buttons.get(mon.id)
  if(old){old.setAttribute('aria-selected','false');old.tabIndex=-1}
  selected=mon
  if(button){
   button.setAttribute('aria-selected','true')
   button.tabIndex=0
   const index=results.indexOf(mon)
   $('scroll').value=index
   $('scroll').setAttribute('aria-valuetext',mon.name+' ('+(index+1)+' of '+results.length+')')
   $('list').firstElementChild.style.setProperty('--slot',index+.5)
  }
  $('picker').textContent=dialog.classList.contains('choosing')?'Back to entry':'No.'+pad(number(mon))+' '+mon.name
  $('number').textContent='No.'+pad(number(mon))
  $('name').textContent=mon.name.toUpperCase()
  $('category').textContent=mon.category.toUpperCase()+' POKéMON'
  $('height').textContent=mon.height.toFixed(1)+' m'
  $('weight').textContent=mon.weight.toFixed(1)+' kg'
  $('description').textContent=mon.description
  cell($('cry-art'),mon.id)
  $('cry-title').querySelector('span').textContent=mon.name.toUpperCase()
  $('listen').setAttribute('aria-label','Play '+mon.name+' cry')
  $('listen').title='Play '+mon.name+' cry (A)'
  cell($('front'),mon.id)
  $('front').setAttribute('aria-label',mon.name)
  cell($('print'),mon.id)
  $('print').hidden=!mon.hasFootprint
  $('print').setAttribute('aria-label',mon.name+' footprint')
  $('current').textContent='No.'+pad(number(mon))+' '+mon.name
  const types=$('types')
  types.textContent=mon.types.join(' / ')
  if(mon.types.every(t=>model.badges?.[t])){
   types.replaceChildren(...mon.types.map(t=>{
    const icon=new Image()
    icon.src=model.badges[t];icon.alt=t
    return icon
   }))
  }
  updatePage()
 }
 // The four additional screens share selection, history and the native entry footer.
 let shiny=false
 function paintPalette(){
  dialog.classList.toggle('is-shiny',shiny)
  dialog.style.setProperty('--dex-shiny','url('+selected.guide.shiny+')')
  $('shiny').setAttribute('aria-pressed',String(shiny))
  $('front').setAttribute('aria-label',(shiny?'Shiny ':'')+selected.name)
 }
 function updatePage(){
  if(tab!=='cry'&&dialog.dataset.tab==='cry')stopCry()
  dialog.dataset.tab=tab
  if(results.length&&!dialog.classList.contains('choosing')){
   $('picker').textContent=tab==='info'?'Browse Pokémon':'No.'+pad(number(selected))+' '+selected.name
  }
  if(tab==='cry'&&!source)drawCry()
  for(const page of pages){
   $(page).hidden=page!==tab
   $('tab-'+page).setAttribute('aria-selected',page===tab)
   $('tab-'+page).tabIndex=page===tab?0:-1
  }
  const sparkle=$('shiny'),restoreFocus=document.activeElement===sparkle
  paintPalette()
  const host=tab==='cry'?$('cry'):$('info')
  if(sparkle.parentNode!==host)host.append(sparkle)
  if(restoreFocus)sparkle.focus({preventScroll:true})
  if(tab==='area')updateAreas()
  if(tab==='size'){
   drawSize($('size').querySelector('canvas'),selected,trainer,model.images)
   $('trainer').textContent='Size compared to '+trainer.toUpperCase()
  }
  if(active()&&trail.kind==='dex'){
   const id=selected.id,view=tab
   const state={query:$('search').value,region:$('region').value,order:$('sort').value,trainer,shiny}
   trail.record('dex',()=>open(id,view,true,state),{replace:true,url:url(id,view)})
  }
 }
 function updateAreas(){
  const rows=selected.areas.filter(r=>r.chance||catchMethods.has(r.method)).map(row=>{
   const cell=atlasIslandCells[row.target]
   return cell&&!row.cells?.length?{...row,cells:[cell],marker:true}:row
  })
  const wild=rows.filter(row=>row.chance)
  $('odds').hidden=!wild.length
  const places=$('places')
  places.replaceChildren()
  if(!rows.length)places.append(element('div','dex-way','Area Unknown'))
  if(wild.length)places.append(wildTable(wild))
  for(const row of rows){
   if(row.chance)continue
   const item=element('div','dex-way')
   item.append(destination(row),element('div','dex-method',row.method+(row.level?' (Lv. '+row.level+')':'')))
   if(row.note)item.append(element('div','dex-note',row.note))
   if(row.related){
    const related=model.entries[row.related-1]
    const link=element('button','dex-related','View '+related.name)
    link.onclick=()=>{showRelated(related);$('tab-info').focus()}
    item.append(link)
   }
   places.append(item)
  }
  places.scrollTop=0
  const mapped=drawAreas($('map').querySelector('canvas'),$('spots'),rows,model.images,model.glow)
  $('unknown').hidden=!rows.length||!!mapped
 }
 function showRelated(mon,view='info'){
  $('search').value=''
  if(!mon.hoenn)$('region').value='national'
  tab=view
  filter(mon)
 }
 function filter(preferred=selected){
  const query=normalize($('search').value)
  $('clear').hidden=!$('search').value
  results=model.entries.filter(mon=>number(mon)&&(
   !query||(/^\d+$/.test(query)?Number(query)===number(mon):
    normalize(mon.name).includes(query)||normalize(mon.key).includes(query))))
  const sort=$('sort').value
  results.sort((a,b)=>sort==='number'?number(a)-number(b):
   sort==='name'?a.name.localeCompare(b.name,'en'):b[sort]-a[sort]||number(a)-number(b))
  const list=$('list')
  const rows=results.map(mon=>{
   let button=buttons.get(mon.id)
   if(!button){
    button=element('button','dex-row')
    button.setAttribute('role','option')
    button.setAttribute('aria-selected','false')
    button.tabIndex=-1
    const icon=element('span','dex-icon dex-art')
    cell(icon,mon.id)
    button.append(icon,element('span','dex-n'),element('span','',mon.name))
    button.onclick=()=>{updateEntry(mon);pick(false)}
    buttons.set(mon.id,button)
   }
   button.children[1].textContent=pad(number(mon))
   return button
  })
  const reel=list.firstElementChild
  $('scroll').max=Math.max(0,rows.length-1)
  $('scroll').disabled=rows.length<2
  $('scroll').hidden=!rows.length
  reel.replaceChildren(...rows)
  reel.style.setProperty('--count',rows.length)
  dialog.classList.toggle('no-hits',!results.length)
  dialog.querySelector('.dex-missing').hidden=!!results.length
  $('shiny').disabled=!results.length
  if(!results.length){stopCry();$('picker').textContent=dialog.classList.contains('choosing')?'Back to entry':'No matches'}
  $('find-toggle').querySelector('span').textContent=$('search').value?'Filtered':$('region').value==='hoenn'?'Hoenn':'Search'
  $('empty').hidden=!!results.length
  if(results.length)updateEntry(results.includes(preferred)?preferred:results[0])
  // A new result set should appear immediately, even after jumping to the end.
  for(const animation of reel.getAnimations())animation.finish()
 }
 function step(delta){
  if(!results.length)return
  const next=results[Math.max(0,Math.min(results.length-1,results.indexOf(selected)+delta))]
  if(next===selected)return
  const focused=document.activeElement.matches('[role=option]')
  updateEntry(next)
  if(focused)buttons.get(selected.id).focus({preventScroll:true})
 }
 function pick(on){
  const show=on&&$('picker').offsetWidth>0
  dialog.classList.toggle('choosing',show)
  $('picker').setAttribute('aria-expanded',String(show))
  if(selected)$('picker').textContent=show?'Back to entry':results.length&&tab==='info'?'Browse Pokémon':results.length?'No.'+pad(number(selected))+' '+selected.name:'No matches'
  if(!on&&!$('tools').hidden)$('find-toggle').click()
 }
 function bindList(){
  // Move the selection, never the dialog. Wheel and swipes act like D-pad input.
  const list=$('list')
  const slider=$('scroll')
  slider.oninput=()=>{
   const mon=results[slider.valueAsNumber]
   if(mon&&mon!==selected)updateEntry(mon)
  }
  slider.onwheel=e=>list.onwheel(e)
  let last=-Infinity,distance=0,drag
  list.onwheel=e=>{
   if(e.ctrlKey||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return
   e.preventDefault()
   const unit=e.deltaMode===1?40:e.deltaMode===2?list.clientHeight:1
   const delta=e.deltaY*unit
   // Accumulate small trackpad events. Start a fresh gesture close to its first step.
   if(e.timeStamp-last>160||distance*delta<0)distance=32*Math.sign(delta)
   last=e.timeStamp
   distance+=delta
   const rows=Math.trunc(distance/40)
   if(rows){
    distance-=rows*40
    step(rows)
   }
  }
  list.onpointerdown=e=>{
   if(!e.isPrimary)return
   if(e.pointerType==='mouse'){drag=null;return}
   drag={id:e.pointerId,y:e.clientY,moved:false}
  }
  list.onpointermove=e=>{
   if(e.pointerId!==drag?.id)return
   const height=list.querySelector('[aria-selected=true]')?.offsetHeight*0.65
   if(!height)return
   const rows=Math.trunc((drag.y-e.clientY)/height)
   if(rows){
    drag.moved=true
    drag.y-=rows*height
    step(rows)
   }
  }
  list.onpointerup=()=>{if(drag)drag.id=null}
  list.onpointercancel=()=>{drag=null}
  list.addEventListener('click',e=>{
   if(drag?.moved&&e.detail)e.stopPropagation()
   drag=null
  },true)
 }
 function close(){
  if(!active())return
  dialog.close()
  if(!trail.back())trail.closed('dex')
 }
 function init(){
  dialog.innerHTML=markup
  dialog.classList.add('directory')
  trail.mount(dialog.querySelector(".dex-caption"))
  bindList()
  $('listen').onclick=playCry
  dialog.onclose=stopCry
  const toggle=$('find-toggle'),tools=$('tools')
  $('picker').onclick=()=>{
   if(!results.length&&!dialog.classList.contains('choosing'))searchPanel(true)
   else pick(!dialog.classList.contains('choosing'))
  }
  function searchPanel(show){
   if(show)pick(true)
   tools.hidden=!show
   toggle.setAttribute('aria-expanded',String(show))
   if(show)$('search').focus({preventScroll:true})
   else toggle.focus({preventScroll:true})
  }
  toggle.onclick=()=>searchPanel(tools.hidden)
  function back(){
   if(!tools.hidden)searchPanel(false)
   else if(dialog.classList.contains('choosing'))pick(false)
   else close()
  }
  $('shiny').onclick=()=>{
   if(!results.length)return
   shiny=!shiny
   updatePage()
  }
  $('back').onclick=$('close').onclick=back
  dialog.oncancel=e=>{e.preventDefault();back()}
  dialog.addEventListener('pointerdown',e=>{
   if(!tools.hidden&&!tools.contains(e.target)&&!toggle.contains(e.target)&&!$('back').contains(e.target)&&!$('close').contains(e.target)&&!$('picker').contains(e.target))searchPanel(false)
  })
  function cycle(dir){
   const group=pages
   tab=group[(group.indexOf(tab)+dir+group.length)%group.length]
   updatePage()
   $('tab-'+tab).focus({preventScroll:true})
   selectSound('dex_page')
  }
  menuSwipe(dialog.querySelector('.dex-entry'),cycle)
  $('search').oninput=()=>filter()
  $('clear').onclick=()=>{$('search').value='';filter();$('search').focus()}
  $('region').onchange=$('sort').onchange=()=>filter()
  $('trainer').onclick=()=>{trainer=trainer==='may'?'brendan':'may';updatePage()}
  for(const page of pages)$('tab-'+page).onclick=()=>{selectSound('dex_page');tab=page;updatePage()}
  bindKeys(dialog,(e,key)=>{
   if(e.target.matches('select'))return
   if(e.target.closest('#dex-places')&&['ArrowUp','ArrowDown'].includes(e.key))return
   if(e.target===$('search')){
    if(e.key==='Escape'){e.preventDefault();$('clear').click();searchPanel(false);pick(false);return}
    if(e.key==='Enter'&&results.length){searchPanel(false);pick(false);($('picker').offsetWidth?$('picker'):buttons.get(selected.id)).focus();e.preventDefault()}
    return
   }
   if(key==='s'||key==='select')searchPanel(tools.hidden)
   else if(key==='arrowleft'||key==='arrowright')cycle(key==='arrowright'?1:-1)
   else if(['pageup','pagedown','home','end'].includes(key)){
    step(({pageup:-7,pagedown:7,home:-results.length,end:results.length})[key])
   }else if(key==='a'&&tab==='cry'&&results.length)playCry()
   else if(key==='b')back()
   else if(key==='a'&&tab==='size'&&e.target.matches('[role=tab]'))$('trainer').click()
   else if(key==='a'&&e.target.closest('button,a[href]'))e.target.closest('button,a[href]').click()
   else if(key==='a'&&tab==='size')$('trainer').click()
   else if(['arrowup','arrowdown'].includes(key)){
    step(key==='arrowup'?-1:1)
   }else return
   e.preventDefault();e.stopPropagation()
  })
 }
 dialog.oncancel=e=>{e.preventDefault();close()}
 dialog.onclick=e=>{
  if(e.target===dialog){
   const r=dialog.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
  }
 }
 async function open(species=null,page=null,fromHash=false,snapshot=null){
  if(opening)return

  if(!active()){
   if(!model)dialog.innerHTML='<div class="window dex-status" role="status">Loading Pokédex…</div>'
   dialog.showModal()
  }
  if(!model){
   opening=true
   try{
    ready??=load()
    model=await ready
    init()
   }catch(error){
    console.error(error)
    ready=null
    dialog.innerHTML='<div class="window dex-status">Pokédex unavailable. <button>Back to map</button></div>'
    dialog.querySelector('button').onclick=close
    return
   }finally{opening=false}
  }
  if(!active())return
  dialog.classList.remove('choosing')
  $('picker').setAttribute('aria-expanded','false')
  $('tools').hidden=true
  $('find-toggle').setAttribute('aria-expanded','false')
  $('search').placeholder=innerWidth<390?'Search':'Name or number'
  trail.record('dex',()=>open(null,null,true),{external:fromHash,url:url(selected?.id||1,tab)})
  const mon=typeof species==='number'?model.entries[species-1]:
   species&&model.entries.find(m=>normalize(m.name)===normalize(species)||normalize(m.key)===normalize(species))
  if((species&&!fromHash)||(mon&&mon!==selected)){
   $('search').value=''
   if(!mon?.hoenn||fromHash)$('region').value='national'
   tab='info'
  }
  if(snapshot){
   $('search').value=snapshot.query
   $('region').value=snapshot.region
   $('sort').value=snapshot.order
   trainer=snapshot.trainer
   shiny=snapshot.shiny
  }
  if(page)tab=pages.includes(page)?page:'info'
  const where=$('places').scrollTop
  const restore=mon&&mon===selected&&fromHash
  filter(mon||selected)
  if(restore)$('places').scrollTop=where
  $('tab-'+tab).focus({preventScroll:true})
 }
 document.getElementById('open-moves').onclick=()=>moveBook()
 launcher.onclick=()=>open()
 return {open,get active(){return active()},sync(){

  const match=location.hash.match(/^#pokedex(?:\/(\d{1,3})(?:\/(info|area|cry|size|stats|evolution|moves|breeding))?)?$/i)
  if(match){open(Number(match[1])||null,match[2]?.toLowerCase(),true);return true}
  if(active())dialog.close()
  return false
 }}
}
