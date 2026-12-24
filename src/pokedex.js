import {placeLabel} from '/emerald.js'

// An overlay keeps the map camera and the active Web Audio graph alive.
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
<div class="dex-body">
 <div class="dex-controls">
  <div class="dex-caption"><img src="/pokedex/title.png" alt="Pokédex"><span id="dex-count"></span></div>
  <div class="dex-find"><input id="dex-search" type="search" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="Search Pokémon by name or number" placeholder="Name or number"><button id="dex-clear" aria-label="Clear search" hidden>×</button></div>
  <div class="dex-filters">
   <select id="dex-region" aria-label="Pokédex region"><option value="national">National</option><option value="hoenn">Hoenn</option></select>
   <select id="dex-sort" aria-label="Pokédex order"><option value="number">Number</option><option value="name">Name</option><option value="height">Tallest</option><option value="weight">Heaviest</option></select>
  </div>
 </div>
 <div class="dex-catalog">
  <div id="dex-list" aria-label="Pokémon" role="listbox"><div class="dex-reel" role="presentation"></div></div>
  <div id="dex-empty" hidden>No matching Pokémon.</div>
 </div>
 <div class="dex-entry">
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
    <button id="dex-special" aria-pressed="false" hidden>Show special encounters</button>
    <div id="dex-odds" hidden>Chance per encounter with the listed method.</div>
   </div>
   <div id="dex-places" class="window" tabindex="0" aria-label="Locations and how to obtain"></div>
  </section>
  <section id="dex-cry" role="tabpanel" aria-labelledby="dex-tab-cry" hidden>
   <div id="dex-cry-art" class="dex-art" aria-hidden="true"></div>
   <div id="dex-cry-title">CRY OF<br><span></span></div>
   <canvas width="240" height="144" aria-hidden="true"></canvas>
   <button id="dex-listen" type="button" aria-pressed="false"></button>
   <span id="dex-cry-error" role="status"></span>
  </section>
  <section id="dex-size" role="tabpanel" aria-labelledby="dex-tab-size" hidden>
   <canvas width="240" height="144" role="img"></canvas>
   <button id="dex-trainer" aria-label="Switch trainer"></button>
  </section>
  <div class="dex-step">
   <button id="dex-prev" aria-label="Previous Pokémon"><i class="key key-l"></i>Prev</button>
   <div aria-live="polite"><span id="dex-portrait" class="dex-art" aria-hidden="true"></span><strong id="dex-current"></strong><small id="dex-types"></small></div>
   <button id="dex-next" aria-label="Next Pokémon">Next<i class="key key-r"></i></button>
  </div>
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
function drawAreas(canvas,spots,rows,images,glow){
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
   if(row.target&&(!links.has(index)||row.marker&&!links.get(index).marker))links.set(index,row)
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
   line.insertCell().textContent='Lv. '+row.level
   line.insertCell().textContent=row.chance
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
 let ready,model,selected,results=[],tab='info',special=false,trainer='may'
 let returnHash='',opening=false,restoring=false
 const active=()=>dialog.open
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
    source=null
    $('listen').setAttribute('aria-pressed','false')
    cancelAnimationFrame(frame)
    drawCry(clip,clip.duration+.12)
   }
   source.start(start)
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
  if(mon!==selected){stopCry();special=false}
  const old=buttons.get(selected?.id)
  const button=buttons.get(mon.id)
  if(old){old.setAttribute('aria-selected','false');old.tabIndex=-1}
  selected=mon
  if(button){
   button.setAttribute('aria-selected','true')
   button.tabIndex=0
   const index=results.indexOf(mon)
   $('list').firstElementChild.style.transform='translateY(calc(50% - '+(index+.5)+' * var(--row)))'
   $('prev').disabled=index<=0
   $('next').disabled=index>=results.length-1
  }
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
  cell($('portrait'),mon.id)
  $('front').setAttribute('aria-label',mon.name)
  cell($('print'),mon.id)
  $('print').hidden=!mon.hasFootprint
  $('print').setAttribute('aria-label',mon.name+' footprint')
  $('current').textContent='No.'+pad(number(mon))+' '+mon.name
  $('types').textContent=mon.types.join(' / ')
  updatePage()
 }
 function updatePage(){
  if(tab!=='cry'&&dialog.dataset.tab==='cry')stopCry()
  dialog.dataset.tab=tab
  if(tab==='cry'&&!source)drawCry()
  for(const page of pages){
   $(page).hidden=page!==tab
   $('tab-'+page).setAttribute('aria-selected',page===tab)
   $('tab-'+page).tabIndex=page===tab?0:-1
  }
  if(tab==='area')updateAreas()
  if(tab==='size'){
   drawSize($('size').querySelector('canvas'),selected,trainer,model.images)
   $('trainer').textContent='Size compared to '+trainer.toUpperCase()
  }
  if(active()&&location.hash!==url(selected.id,tab))history.replaceState(history.state,'',url(selected.id,tab))
 }
 function updateAreas(){
  const rows=selected.areas.filter(r=>special||!r.special)
  const toggle=$('special')
  toggle.hidden=!selected.areas.some(r=>r.special)
  toggle.textContent=special?'Hide special encounters':'Show special encounters'
  toggle.setAttribute('aria-pressed',special)
  const wild=rows.filter(row=>row.chance)
  $('odds').hidden=!wild.length
  const places=$('places')
  places.replaceChildren()
  if(!rows.length)places.append(element('div','dex-way','No regular wild encounter. Reveal special encounters to see how to find '+selected.name+'.'))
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
  $('unknown').hidden=!!drawAreas($('map').querySelector('canvas'),$('spots'),rows,model.images,model.glow)
 }
 function showRelated(mon){
  $('search').value=''
  if(!mon.hoenn)$('region').value='national'
  tab='info'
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
  $('count').textContent=results.length+' / '+($('region').value==='national'?386:202)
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
    button.onclick=()=>updateEntry(mon)
    buttons.set(mon.id,button)
   }
   button.children[1].textContent=pad(number(mon))
   return button
  })
  list.firstElementChild.replaceChildren(...rows)
  $('empty').hidden=!!results.length
  $('prev').disabled=$('next').disabled=results.length<2
  if(results.length)updateEntry(results.includes(preferred)?preferred:results[0])
 }
 function step(delta){
  if(!results.length)return
  const next=results[Math.max(0,Math.min(results.length-1,results.indexOf(selected)+delta))]
  if(next===selected)return
  const focused=document.activeElement.matches('[role=option]')
  updateEntry(next)
  if(focused)buttons.get(selected.id).focus({preventScroll:true})
 }
 function bindList(){
  // Move the selection, never the dialog. Wheel and swipes act like D-pad input.
  const list=$('list')
  let last=-Infinity,drag
  list.onwheel=e=>{
   if(e.ctrlKey||!e.deltaY)return
   e.preventDefault()
   if(e.timeStamp-last<85||Math.abs(e.deltaY)<(e.deltaMode?1:4))return
   last=e.timeStamp
   step(Math.sign(e.deltaY))
  }
  list.onpointerdown=e=>{
   if(!e.isPrimary)return
   if(e.pointerType==='mouse'){drag=null;return}
   drag={id:e.pointerId,y:e.clientY,moved:false}
  }
  list.onpointermove=e=>{
   if(e.pointerId!==drag?.id)return
   const height=list.querySelector('[aria-selected=true]')?.offsetHeight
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
  if(history.state?.dex){restoring=true;history.back()}
  else if(location.hash.startsWith('#pokedex'))history.replaceState(null,'',location.pathname+location.search+returnHash)
 }
 function init(){
  dialog.innerHTML=markup
  bindList()
  $('listen').onclick=playCry
  dialog.onclose=stopCry
  $('close').onclick=close
  $('search').oninput=()=>filter()
  $('clear').onclick=()=>{$('search').value='';filter();$('search').focus()}
  $('region').onchange=$('sort').onchange=()=>filter()
  $('special').onclick=()=>{special=!special;updateAreas()}
  $('trainer').onclick=()=>{trainer=trainer==='may'?'brendan':'may';updatePage()}
  $('prev').onclick=()=>step(-1)
  $('next').onclick=()=>step(1)
  for(const page of pages)$('tab-'+page).onclick=()=>{tab=page;updatePage()}
  dialog.onkeydown=e=>{
   if(e.altKey||e.ctrlKey||e.metaKey||e.target.matches('select'))return
   if(e.target.closest('#dex-places')&&['ArrowUp','ArrowDown'].includes(e.key))return
   if(e.target===$('search')){
    if(e.key==='Enter'&&results.length){buttons.get(selected.id).focus();e.preventDefault()}
    return
   }
   const key=e.key.toLowerCase()
   const inTabs=e.target.matches('[role=tab]')
   if(inTabs&&['arrowleft','arrowright'].includes(key)){
    tab=pages[(pages.indexOf(tab)+(key==='arrowright'?1:pages.length-1))%pages.length]
    updatePage();$('tab-'+tab).focus()
   }else if(e.target.matches('[role=option]')&&['arrowleft','arrowright','pageup','pagedown','home','end'].includes(key)){
    // TryDoPokedexScroll jumps seven species for a horizontal D-pad press.
    step(({arrowleft:-7,arrowright:7,pageup:-7,pagedown:7,home:-results.length,end:results.length})[key])
   }else if(key==='a'&&tab==='cry')playCry()
   else if(key==='b')close()
   else if(['arrowup','arrowdown','l','r'].includes(key)){
    step(key==='arrowup'||key==='l'?-1:1)
   }else return
   e.preventDefault();e.stopPropagation()
  }
 }
 dialog.oncancel=e=>{e.preventDefault();close()}
 dialog.onclick=e=>{
  if(e.target===dialog){
   const r=dialog.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
  }
 }
 async function open(species=null,page=null,fromHash=false){
  if(opening)return
  const hash=location.hash
  if(!fromHash)returnHash=hash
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
  if(!fromHash)history.pushState({dex:true},'',url(selected?.id||1,tab))
  const mon=typeof species==='number'?model.entries[species-1]:
   species&&model.entries.find(m=>normalize(m.name)===normalize(species)||normalize(m.key)===normalize(species))
  if((species&&!fromHash)||(mon&&mon!==selected)){
   special=false
   $('search').value=''
   if(!mon?.hoenn||fromHash)$('region').value='national'
   tab='info'
  }
  if(page)tab=page
  const where=$('places').scrollTop
  const restore=mon&&mon===selected&&fromHash
  filter(mon||selected)
  if(restore)$('places').scrollTop=where
  $('tab-'+tab).focus({preventScroll:true})
 }
 launcher.onclick=()=>open()
 return {open,get active(){return active()},sync(){
  if(restoring){restoring=false;return true}
  const match=location.hash.match(/^#pokedex(?:\/(\d{1,3})(?:\/(info|area|cry|size))?)?$/i)
  if(match){open(Number(match[1])||null,match[2]?.toLowerCase(),true);return true}
  if(active())dialog.close()
  return false
 }}
}
