// Shared menu pass
import {directorySlider,bindKeys,pocketStrip,trail,menuSwipe,selectSound} from '/emerald.js'
const titles=['Match Call','Ribbons']
const dialog=document.createElement('dialog')
dialog.id='pokenav'
document.body.append(dialog)
const $=s=>dialog.querySelector(s)
const style=document.createElement('link')
style.rel='stylesheet'
style.href='/pokenav.css'
const styled=new Promise((resolve,reject)=>{style.onload=resolve;style.onerror=reject})
document.head.append(style)
let data,api,section=0,leader=0,ribbon=1

// Fit the native card independently of the menu controls and editable fields.
const cardFit=new ResizeObserver(([entry])=>{
 const {width,height}=entry.contentRect
 if(!width||!height)return
 const fit=Math.min(3,width/240,height/160)
 // Snap the entire card together when this still fills the available stage.
 const scale=Math.floor(fit*devicePixelRatio)/devicePixelRatio
 entry.target.style.setProperty('--card-scale',scale>=fit*.85?scale:fit)
})
let loading
export function loadDirectory(){
 return loading??=fetch('/interface/pokenav.json').then(res=>{
  if(!res.ok)throw Error('Missing pokenav.json')
  return res.json()
 }).catch(error=>{loading=null;throw error})
}
export function openMatchCall(bridge){return openDevice(bridge,false,0)}
export function openRibbons(bridge){return openDevice(bridge,false,1)}
async function openDevice(bridge,trainer,part=0){
 cardMode=trainer
 dialog.classList.add('pn-device')
 dialog.setAttribute('aria-label',trainer?'Trainer Card':titles[part])
 api=bridge
 data=await loadDirectory()
 await styled
 if(!trainer&&part===0){
  api.entries=directory()
  if(!api.entries)return false
 }
 dialog.showModal()
 if(trainer)drawCard()
 else showSection(part)
}
dialog.onclose=()=>{
 stopAward()
 if(dialog.open)return
 endCall?.()
 if(trail.kind?.startsWith('device:'))trail.closed(trail.kind)

 cardFit.disconnect()
 if(!document.querySelector('dialog[open],#atlas-menu:not([hidden])'))document.getElementById('menu-trigger').focus({preventScroll:true})
}
function back(){if(endCall)return endCall();if(cardMode)return cardBack();dialog.close();api.returnToMenu?.()}
dialog.oncancel=e=>{e.preventDefault();back()}
dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
function rememberDevice(){
 const host=$('.pn-bar')
 if(host)trail.mount(host,host.querySelector(':scope > [aria-label="Back"]'))
 if(trail.busy)return
 const bridge=api,trainer=cardMode,part=section,index=leader,award=ribbon
 const face=cardPage,badgeIndex=slot
 const group=$('.mc-groups [aria-pressed=true]')?.textContent
 const scroll=$('.pn-leaders')?.scrollTop||0
 const kind='device:'+(trainer?face:part)
 trail.record(kind,async()=>{
  leader=index
  ribbon=award
  // Keep the original contact list, including any guest clicked on the map.
  api=bridge
  cardMode=trainer
  dialog.setAttribute('aria-label',trainer?'Trainer Card':titles[part])
  dialog.showModal()
  if(trainer){
   if(face==='wallet')wallet(badgeIndex)
   else if(face==='edit')editCard()
   else drawCard(face==='back')
   return
  }
  showSection(part)
  if(part===0){
   const filters=[...dialog.querySelectorAll('.mc-groups button')]
   filters.find(b=>b.textContent===group)?.click()
   const row=dialog.querySelectorAll('.pn-leaders button')
   const active=[...row].find(b=>b.textContent===bridge.entries[index].name)
   active?.focus({preventScroll:true})
   $('.pn-leaders').scrollTop=scroll
   active?.scrollIntoView({block:'nearest'})
  }
 },{replace:true})
}
function showSection(i){
 stopAward()
 endCall?.()
 section=i
 const name=titles[i]
 dialog.innerHTML='<div class="pn-page"><div class="pn-bar app-bar">'+name.toUpperCase()+'<button aria-label="Back"><i class="key key-b" aria-hidden="true"></i>Back</button></div><div class="pn-content"></div><output aria-live="polite"></output></div>'
 $('.pn-bar button').onclick=back
 if(i===0)contacts($('.pn-content'))
 else awards($('.pn-content'))
 rememberDevice()
}
bindKeys(dialog,(e,k)=>{
 if(cardMode)return cardKeys(e)
 if(e.target.closest('.atlas-history'))return
 if(advanceCall&&['a','b','escape'].includes(k)){
  e.preventDefault()
  if(!e.repeat)(k==='a'?advanceCall:endCall)()
  return
 }
 if(k==='b'){e.preventDefault();if(!e.repeat)back();return}
 if(k==='escape'||k==='p'){e.preventDefault();dialog.close();return}
 if(k==='a'){
  e.preventDefault()
  // The Ribbons screen owns A, even when a tap left focus on the dialog.
  // Enter and Space still activate focused map and Back buttons.
  if(!e.repeat)(section===1?$('.aw-stage'):e.target).click()
  return
 }
 const step={arrowdown:1,arrowright:1,arrowup:-1,arrowleft:-1}[k]
 if(!step||e.target.closest('.aw-archive'))return
 e.preventDefault()
 const vertical=k==='arrowdown'||k==='arrowup'
 if(section===0&&!vertical&&e.target.closest('.mc-groups')){
  const groups=[...dialog.querySelectorAll('.mc-groups button')]
  const next=groups[(groups.indexOf(e.target)+step+groups.length)%groups.length]
  next.click()
  next.focus()
  return
 }
 if(section===1){
  moveAward(vertical,step)
 }else if(vertical){
  const rows=[...dialog.querySelectorAll('.pn-leaders button:not([hidden])')]
  const index=rows.findIndex(row=>row.getAttribute('aria-pressed')==='true')
  if(rows.length>1)selectSound('dex_scroll')
  rows[(index+step+rows.length)%rows.length].focus()
 }else{
  const actions=[$('.pn-leaders button[aria-pressed=true]'),...dialog.querySelectorAll('.pn-actions button:not(:disabled):not([hidden]),.pn-party button')]
  actions[(actions.indexOf(e.target)+step+actions.length)%actions.length].focus()
 }
})

function directory(){
 const player=profile().portrait?'May':'Brendan'
 const entries=[...data.leaders,...data.contacts.filter(l=>l.name!==player||api.actor?.title===player).sort((a,b)=>a.name.localeCompare(b.name))].map(l=>({...l}))
 const clicked=api.actor
 const matches=(l,{o,area})=>{
  if(l.city)return l.name.split(' & ').some(n=>o.title==='Leader '+n)
  if(l.name==='Mr. Stone')return area.file==='RustboroCity_DevonCorp_3F'&&o.dialogue?.[0]?.startsWith('MR. STONE:')
  if(l.name==='Prof. Birch')return o.title==='Professor Birch'
  if(['Scott','Steven','Wally','Wallace','May','Brendan','Mom'].includes(l.name))
   return o.title===l.name||o.title==='Pokémon Trainer '+l.name
  if(l.location!==area.file)return false
  const label=o.title.split(' (')[0]
  return l.name.split(' & ').some(n=>label===n||label.endsWith(' '+n))
 }
 for(const l of entries){
  const candidates=api.targets.filter(t=>matches(l,t))
  l.target=candidates.find(t=>t.o===clicked?.object)||
   candidates.find(t=>l.city?t.area.name===l.city+' Gym':t.area.file===l.location)||candidates[0]
 }
 if(clicked){
  const found=entries.findIndex(l=>l.target?.o===clicked.object)
  if(found>=0){
   leader=found
   if(clicked.lineup)entries[found].team=clicked.lineup
  }
  else{
   const target=api.targets.find(t=>t.o===clicked.object)
   if(!target)return null
   const {area,o}=target
   const guest=data.guests[o.battleKey??(area.file+':'+o.x+':'+o.y)]
   if(!guest)return null
   leader=entries.length
   entries.push({...guest,team:clicked.lineup??guest.team,pic:data.portraits[guest.portrait],target})
  }
 }else if(leader>=entries.length)leader=0
 return entries
}
const leagueOrder=['Sidney','Phoebe','Glacia','Drake','Wallace']
const groupNames=['All','Gym Leaders','League','Trainers','Friends']
function groupOf(contact){
 if(contact.city)return 'Gym Leaders'
 if(leagueOrder.includes(contact.name))return 'League'
 if(contact.profile||contact.guest)return 'Trainers'
 return 'Friends'
}
// Emerald stores pages (\p), scrolling prompts (\l) and line breaks (\n)
// separately. Keep the unexpanded text until a call starts, since the card can change.
const frameMs=1000/59.7275
const callCounts=new Map()
function conversation(contact){
 const player=profile()
 const key='hoenn.calls.v1.'+contact.name
 let turn=callCounts.get(key)??0
 try{turn=Number(localStorage.getItem(key))||turn}catch{}
 callCounts.set(key,turn+1)
 try{localStorage.setItem(key,String(turn+1))}catch{}
 const ids=contact.callIds
 const id=ids[turn%ids.length]
 const round=Math.floor(turn/ids.length)
 const vars={PLAYER:player.stats[0],TRAINER_NAME:contact.caller,MAP_NAME:contact.route}
 let text=data.calls.texts[id],sample=''
 if(id==='DexRating'){
  const r=data.calls.ratings
  const total=Number(player.stats[3])||0
  // The card has one total, not separate seen, caught and regional counters.
  const regional=Math.min(total,202)
  const rating=regional>=200?'DexCompleted':'LessThan'+(10+10*Math.floor(regional/10))
  const numbers=(s,n)=>s.replaceAll('{STR_VAR_1}',n).replaceAll('{STR_VAR_2}',n)
  text=[r.AreYouCurious,numbers(r.SoYouveSeenAndCaught,regional),r[rating]]
  if(total>202)text.push(numbers(r.OnANationwideBasis,total))
  text=text.join('\\p')
  sample='Estimate from Trainer Card'
 }else if(id.startsWith('Battle')){
  // The atlas has no save file or Frontier win records.
  vars.FACILITY_NAME=id.startsWith('BattleDome')?'BATTLE DOME':id.startsWith('BattlePike')?'BATTLE PIKE':
   id.startsWith('BattlePyramid')?'BATTLE PYRAMID':['BATTLE TOWER','BATTLE PALACE','BATTLE ARENA','BATTLE FACTORY'][round%4]
  vars.FRONTIER_STREAK=id.startsWith('BattleFrontierRecord')?'14':'7'
  sample='Sample Frontier record'
 }
 if(contact.wild?.length)vars.SPECIES_IN_ROUTE=contact.wild[round%contact.wild.length]
 if(contact.team.length)vars.SPECIES_IN_PARTY=contact.team[round%contact.team.length].split(' Lv.')[0].toUpperCase()
 text=text.replace(/\{(\w+)\}/g,(_,name)=>vars[name])
 const pages=[{text:'·····',dial:true}]
 for(const page of text.split('\\p')){
  const lines=page.split('\\l')
  lines.forEach((s,i)=>pages.push({text:s.replaceAll('\\n','\n'),scroll:i>0}))
 }
 return {pages,sample}
}

let endCall,advanceCall
function beginCall(contact,button,output,after){
 endCall?.()
 const {pages,sample}=conversation(contact)
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 let index=0,frame=0,finish,scroll
 const icon=document.createElement('i')
 icon.className='nav-device'
 icon.setAttribute('aria-hidden','true')
 output.style.setProperty('--call-arrow','url('+data.calls.arrow+')')
 const text=document.createElement('span')
 const note=document.createElement('small')
 note.textContent=sample
 note.hidden=!sample
 output.classList.add('mc-dialogue')
 output.replaceChildren(icon,note,text)
 output.hidden=false
 output.setAttribute('aria-live','off')
 const announcement=document.createElement('span')
 announcement.className='mc-announce'
 announcement.setAttribute('role','status')
 output.append(announcement)
 function print(){
  const page=pages[index]
  const previous=text.textContent.split('\n').at(-1)
  const prefix=page.scroll?previous+'\n':''
  const full=prefix+page.text
  const letters=Array.from(page.text)
  const scrollTime=page.scroll&&!reduced?8*frameMs:0
  const start=performance.now()+scrollTime
  button.textContent='Next'
  output.classList.remove('mc-wait')
  if(scrollTime){
   scroll=text.animate([{transform:'translateY(0)'},{transform:'translateY(-1em)'}],{duration:scrollTime,easing:'steps(8)'})
  }
  finish=()=>{
   cancelAnimationFrame(frame)
   scroll?.cancel()
   text.textContent=full
   announcement.textContent=page.dial?'Calling '+contact.name:full
   finish=null
   button.textContent=index===pages.length-1?'Done':'Next'
   output.classList.toggle('mc-wait',index<pages.length-1)
  }
  if(reduced){finish();return}
  // Mid-speed text prints every fourth frame. The dial string uses speed 1
  // plus a PAUSE 4 command and its enter/exit frames between dots.
  function tick(now){
   if(now>=start){
    const count=1+Math.floor((now-start)/frameMs/(page.dial?7:4))
    if(count>=letters.length){finish();return}
    text.textContent=prefix+letters.slice(0,count).join('')
   }
   frame=requestAnimationFrame(tick)
  }
  tick(start-scrollTime)
 }
 endCall=()=>{
  cancelAnimationFrame(frame)
  scroll?.cancel()
  output.hidden=true
  output.classList.remove('mc-dialogue','mc-wait')
  output.replaceChildren()
  output.setAttribute('aria-live','polite')
  output.onclick=null
  endCall=advanceCall=null
  selectSound('pokenav_hang_up',data.calls.sounds)
  after()
 }
 advanceCall=()=>{
  if(finish){finish();return}
  if(++index===pages.length){endCall();return}
  selectSound()
  print()
 }
 output.onclick=advanceCall
 selectSound('pokenav_call',data.calls.sounds)
 print()
}


function contacts(panel){
 const entries=api.entries
 const page=$('.pn-page')
 for(const [key,value] of Object.entries(data.match))page.style.setProperty('--mc-'+key,'url('+value+')')
 $('.pn-bar').firstChild.remove()
 const title=document.createElement('span')
 title.className='app-title'
 title.textContent='MATCH CALL'
 title.setAttribute('aria-label','Match Call')
 const locationLabel=document.createElement('span')
 locationLabel.className='mc-location'
 const heading=document.createElement('div')
 heading.className='app-name'
 heading.append(title)
 $('.pn-bar').prepend(heading)
 panel.classList.add('pn-calls')
 panel.innerHTML='<div class="slider-wrap"><div class="pn-leaders"></div></div><div class="pn-profile"><img alt=""><div class="pn-actions"><button>Call</button><button>Visit Gym</button></div></div><div class="pn-party" aria-label="Pokémon team"></div>'
 $('.pn-profile img').after(locationLabel)
 const [call,visit]=dialog.querySelectorAll('.pn-actions button')
 const info=action('Profile',null,$('.pn-actions'))
 visit.before(info)
 const output=$('output')
 function show(i){
  endCall?.()
  leader=i
  const l=entries[i]
  const destination=l.target?.area
  $('.pn-profile img').alt=l.name
  locationLabel.textContent=destination?.name||({Gabrielle:'Mt. Pyre 3F',Valerie:'Mt. Pyre 6F'}[l.name]??'Pokémon League')
  locationLabel.title=locationLabel.textContent
  const phone=Boolean(l.callIds)
  const label=l.guest?'Talk':phone?'Call':'Profile'
  rows.forEach((b,j)=>b.setAttribute('aria-pressed',j===i))
  $('.pn-profile img').src=l.pic
  const team=$('.pn-party')
  team.replaceChildren()
  team.scrollTop=0
  if(!l.team.length){
   const note=document.createElement('span')
   note.textContent='No battle team'
   team.append(note)
  }
  for(let n=0;l.team.length&&n<6;n++){
   const member=l.team[n]
   const row=document.createElement(member?'button':'div')
   row.style.backgroundImage='url('+(member?data.party.slot:data.party.empty)+')'
   if(member){
    const [species,level]=member.split(' Lv.')
    const icon=document.createElement('img')
    icon.alt=''
    icon.src=data.party.icons[species]
    const lv=document.createElement('span')
    lv.textContent='Lv.'+level
    row.append(icon,species.toUpperCase(),lv)
    row.setAttribute('aria-label','Open '+species+' in Pokédex')
    row.onclick=()=>{dialog.close();api.pokemon(species)}
   }else row.className='pn-empty'
   team.append(row)
  }
  let page=0
  function reset(){
   output.hidden=true
   page=0
   call.textContent=label
   info.hidden=!l.profile||!phone
   info.textContent='Profile'
  }
  function showInfo(){
   endCall?.()
   if(page===l.speech.length)return reset()
   output.hidden=false
   output.textContent=l.speech[page++].replaceAll('{PLAYER}',profile().stats[0]).replaceAll('\n',' ')
   const source=phone?info:call
   source.textContent=page<l.speech.length?'Next':'Done'
  }
  reset()
  call.toggleAttribute('data-call',phone)
  info.onclick=showInfo
  call.onclick=()=>{
   if(!phone)return showInfo()
   if(advanceCall)return advanceCall()
   reset()
   info.hidden=true
   beginCall(l,call,output,reset)
  }
  visit.textContent=l.city?'Visit Gym':'Visit'
  visit.disabled=!destination
  visit.title=destination?'Find '+l.name:'This room is not in the atlas yet.'
  visit.onclick=()=>{dialog.close();api.visit(l.target)}
  rememberDevice()
 }
 entries.forEach((l,i)=>{
  const b=document.createElement('button')
  const sprites=document.createElement('span')
  for(const src of l.walkers){
   const img=document.createElement('img')
   img.alt=''
   img.src=src
   sprites.append(img)
  }
  b.append(sprites,l.name)
  b.onfocus=b.onclick=()=>show(i)
  $('.pn-leaders').append(b)
 })
 const groups=document.createElement('div')
 groups.className='mc-groups'
 groups.setAttribute('role','group')
 groups.setAttribute('aria-label','Contact groups')
 panel.before(groups)
 const rows=[...dialog.querySelectorAll('.pn-leaders button')]
 function filter(group){
  displayGroup(groupNames.indexOf(group))
  const visible=[]
  rows.forEach((row,i)=>{
   row.hidden=group!=='All'&&groupOf(entries[i])!==group
   if(!row.hidden)visible.push(i)
  })
  if(group==='League')visible.sort((a,b)=>leagueOrder.indexOf(entries[a].name)-leagueOrder.indexOf(entries[b].name))
  for(const i of visible)rowList.append(rows[i])
  const index=visible.includes(leader)?leader:visible[0]
  show(index)
  rows[index].scrollIntoView({block:'nearest'})
 }
 const rowList=$('.pn-leaders')
 directorySlider(rowList,'Contact list position')
 for(const name of groupNames){
  const button=action(name,()=>filter(name),groups)
  button.title=({League:'Elite Four and Champion',Friends:'Rivals, family and story contacts',Trainers:'Rematch trainers'})[name]||name
 }
 const displayGroup=pocketStrip(groups,$('.pn-bar'))
 filter(api.actor?groupOf(entries[leader]):'All')
 rows[leader].focus({preventScroll:true})
}
const categories=['Cool','Beauty','Cute','Smart','Tough']
const ranks=['Normal','Super','Hyper','Master']
const flavors=['Spicy','Dry','Sweet','Bitter','Sour']
const awardsByRow=[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20],[0,21,22,23,24],[25,26,27,28,29,30,31]]
const hall=['LilycoveCity_ContestLobby','Contest Hall']
const tower=['BattleFrontier_BattleTowerLobby','Battle Tower']
const others={
 0:['Beat Wallace after the Elite Four. Enter the Hall of Fame with this Pokémon in your party.',['EverGrandeCity_PokemonLeague_1F','Pokémon League']],
 21:['Take this Pokémon into a Level 50 Battle Tower challenge. Complete a set with a streak of at least 56 wins.',tower],
 22:['Take this Pokémon into an Open Level Battle Tower challenge. Complete a set with a streak of at least 56 wins.',tower],
 23:['Speak to the Lilycove Museum curator, then win Master Rank with at least 800 points to meet the artist.',hall,['LilycoveCity_LilycoveMuseum_2F','Art Museum']],
 24:['Earn all 510 effort points. Put this Pokémon first and show it to the woman at Slateport Market.',['SlateportCity','Slateport Market']],
}
// English gift_ribbon_descriptions.h, in save ID order (1–64). Zero means blank.
const giftText=[
 ["2003 REGIONAL TOURNEY", "CHAMPION RIBBON"],
 ["2003 NATIONAL TOURNEY", "CHAMPION RIBBON"],
 ["2003 GLOBAL CUP", "CHAMPION RIBBON"],
 ["2003 REGIONAL TOURNEY", "Runner-up RIBBON"],
 ["2003 NATIONAL TOURNEY", "Runner-up RIBBON"],
 ["2003 GLOBAL CUP", "Runner-up RIBBON"],
 ["2003 REGIONAL TOURNEY", "Semifinalist RIBBON"],
 ["2003 NATIONAL TOURNEY", "Semifinalist RIBBON"],
 ["2003 GLOBAL CUP", "Semifinalist RIBBON"],
 ["2004 REGIONAL TOURNEY", "CHAMPION RIBBON"],
 ["2004 NATIONAL TOURNEY", "CHAMPION RIBBON"],
 ["2004 GLOBAL CUP", "CHAMPION RIBBON"],
 ["2004 REGIONAL TOURNEY", "Runner-up RIBBON"],
 ["2004 NATIONAL TOURNEY", "Runner-up RIBBON"],
 ["2004 GLOBAL CUP", "Runner-up RIBBON"],
 ["2004 REGIONAL TOURNEY", "Semifinalist RIBBON"],
 ["2004 NATIONAL TOURNEY", "Semifinalist RIBBON"],
 ["2004 GLOBAL CUP", "Semifinalist RIBBON"],
 ["2005 REGIONAL TOURNEY", "CHAMPION RIBBON"],
 ["2005 NATIONAL TOURNEY", "CHAMPION RIBBON"],
 ["2005 GLOBAL CUP", "CHAMPION RIBBON"],
 ["2005 REGIONAL TOURNEY", "Runner-up RIBBON"],
 ["2005 NATIONAL TOURNEY", "Runner-up RIBBON"],
 ["2005 GLOBAL CUP", "Runner-up RIBBON"],
 ["2005 REGIONAL TOURNEY", "Semifinalist RIBBON"],
 ["2005 NATIONAL TOURNEY", "Semifinalist RIBBON"],
 ["2005 GLOBAL CUP", "Semifinalist RIBBON"],
 ["POKéMON BATTLE CUP", "CHAMPION RIBBON"],
 ["POKéMON BATTLE CUP", "Runner-up RIBBON"],
 ["POKéMON BATTLE CUP", "Semifinalist RIBBON"],
 ["POKéMON BATTLE CUP", "Participation RIBBON"],
 ["POKéMON LEAGUE", "CHAMPION RIBBON"],
 ["POKéMON LEAGUE", "Runner-up RIBBON"],
 ["POKéMON LEAGUE", "Semifinalist RIBBON"],
 ["POKéMON LEAGUE", "Participation RIBBON"],
 ["ADVANCE CUP", "CHAMPION RIBBON"],
 ["ADVANCE CUP", "Runner-up RIBBON"],
 ["ADVANCE CUP", "Semifinalist RIBBON"],
 ["ADVANCE CUP", "Participation RIBBON"],
 ["POKéMON Tournament", "Participation RIBBON"],
 ["POKéMON Event", "Participation RIBBON"],
 ["POKéMON Festival", "Participation RIBBON"],
 ["Difficulty-clearing", "Commemorative RIBBON"],
 ["RIBBON awarded for", "clearing all challenges."],
 ["100-straight Win", "Commemorative RIBBON"],
 ["DARKNESS TOWER Clear", "Commemorative RIBBON"],
 ["RED TOWER Clear", "Commemorative RIBBON"],
 ["BLACKIRON TOWER Clear", "Commemorative RIBBON"],
 ["FINAL TOWER Clear", "Commemorative RIBBON"],
 ["Legend-making", "Commemorative RIBBON"],
 ["POKéMON CENTER TOKYO", "Commemorative RIBBON"],
 ["POKéMON CENTER OSAKA", "Commemorative RIBBON"],
 ["POKéMON CENTER NAGOYA", "Commemorative RIBBON"],
 ["POKéMON CENTER NY", "Commemorative RIBBON"],
 ["Summer Holidays RIBBON", ""],
 ["Winter Holidays RIBBON", ""],
 ["Spring Holidays RIBBON", ""],
 ["Evergreen RIBBON", ""],
 ["Special Holiday RIBBON", ""],
 ["Hard Worker RIBBON", ""],
 ["Lots of Friends RIBBON", ""],
 ["Full of Energy RIBBON", ""],
 ["A commemorative RIBBON", "for a loved POKéMON."],
 ["RIBBON that shows", "love for POKéMON."]
]
// Historical references: https://bulbapedia.bulbagarden.net/wiki/List_of_Ribbons_in_the_games#Gift_Ribbons
// Later guide examples: https://www.psypokes.com/dp/ribbons.php
const giftHistory={
 25:[23,'Later guides pair Marine with the 2005 national runner-up message. Its distribution in Emerald is unconfirmed.'],
 26:[8,'Later guides pair Land with a 2003 national semifinalist finish. No Emerald distribution is confirmed.'],
 27:[0,'Sky has its own icon in Emerald. No confirmed event tells us which message it carried.'],
 28:[32,'Pokémon Festa awarded Country to Pokémon League winners in 2004 and 2005. World shares its championship message.'],
 29:[44,'In Pokémon Colosseum and XD, purifying a Shadow Pokémon earned it this ribbon. A GameCube trade brought the message to Emerald.'],
 30:[45,'A team that won 100 battles in a row at Mt. Battle in Pokémon Colosseum or XD could bring Earth to Hoenn by trade.'],
 31:[32,'World marked a Pokémon League victory at Pokémon Festa in 2004 or 2005. Its icon differs from Country even though the text matches.']
}
function giftCopy(i){
 const [id,history]=giftHistory[i]
 const message=id?giftText[id-1].join('<br>'):'Message unknown'
 const groups=[[1,9,'2003'],[10,18,'2004'],[19,27,'2005'],[28,42,'Cups and events'],[43,50,'Challenges'],[51,54,'Pokémon Centers'],[55,64,'Holidays and keepsakes']]
 return '<strong>'+(i<27?'Guide example<br>':'')+message+'</strong><p>'+history+'</p>'+
  '<details class="aw-archive"><summary>All 64 gift messages</summary>'+
  '<p>Emerald saves a message number for each of the seven Special ribbons. These messages are shared across slots. Some may never have been awarded.</p>'+
  groups.map(([start,end,title])=>'<details><summary>'+title+'</summary><ol start="'+start+'">'+
   giftText.slice(start-1,end).map(lines=>'<li>'+lines.filter(Boolean).join('<br>')+'</li>').join('')+'</ol></details>').join('')+'</details>'
}
function moveAward(vertical,step){
 const row=awardsByRow.findIndex(r=>r.includes(ribbon))
 const col=awardsByRow[row].indexOf(ribbon)
 const next=awardsByRow[vertical?(row+step+7)%7:row]
 const i=next[vertical?Math.min(col,next.length-1):(col+step+next.length)%next.length]
 $('.pn-ribbons [data-award="'+i+'"]').focus()
}
let stopAward=()=>{}
const venues={0:'league',21:'tower',22:'victory',23:'museum',24:'market'}
function awards(panel){
 const art=data.showcase
 const page=panel.parentNode
 page.classList.add('awards-page')
 page.querySelector('output').remove()
 const plaque=document.createElement('strong')
 plaque.className='app-title'
 plaque.textContent=titles[section].toUpperCase()
 $('.pn-bar').firstChild.replaceWith(plaque)
 page.style.setProperty('--aw-bg','url('+art.pattern+')')
 page.style.setProperty('--aw-summary','url('+art.summary+')')
 panel.className='award-layout'
 const label=s=>'<img alt="'+s+'" src="'+art.labels[s.toLowerCase()]+'">'
 const cell=i=>'<button data-award="'+i+'" aria-label="'+data.ribbons[i].name+'"><img alt="" src="'+data.ribbons[i].pic+'"></button>'
 panel.innerHTML=`<div class="pn-ribbons">
  <div class="aw-matrix"><b>CONTEST</b>${ranks.map(label).join('')}
   ${categories.map((s,i)=>label(s)+awardsByRow[i].map(cell).join('')).join('')}</div>
  <div class="aw-group">ACHIEVEMENTS</div><div class="aw-row">${awardsByRow[5].map(cell).join('')}</div>
  <div class="aw-group">SPECIAL</div><div class="aw-row">${awardsByRow[6].map(cell).join('')}</div>
 </div>
 <div class="award-card">
  <button class="aw-stage" aria-keyshortcuts="A" title="Press A or click the ribbon to celebrate" aria-label="Replay ribbon celebration">
   <img class="aw-crowd" alt="" src="${art.crowd}"><img class="aw-big" alt=""><img class="aw-judge" alt="" src="${art.judge}"><img class="aw-star" alt="" src="${art.star}"><img class="aw-meter" alt="" src="${art.applause}"><span class="aw-hint game-action"><i class="key key-a" aria-hidden="true"></i><span>Celebrate</span></span><img class="aw-curtain" alt="" src="${art.curtain}">
  </button>
  <div class="aw-copy" aria-live="polite"></div><div class="aw-links"></div>
 </div>`
 const buttons=[...panel.querySelectorAll('[data-award]')]
 const big=$('.aw-big'),curtain=$('.aw-curtain'),links=$('.aw-links')
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 const stage=$('.aw-stage'),meter=$('.aw-meter'),star=$('.aw-star')
 function link(name,action){
  const button=document.createElement('button')
  button.textContent=name
  button.onclick=()=>{dialog.close();action()}
  links.append(button)
 }
 function select(i){
  if(ribbon===i&&big.hasAttribute('src'))return
  stopAward()
  ribbon=i
  for(const b of buttons){
   const active=+b.dataset.award===i
   b.tabIndex=active?0:-1
   b.setAttribute('aria-pressed',String(active))
  }
  const r=data.ribbons[i],row=Math.floor((i-1)/4),rank=(i-1)%4
  const contest=i>0&&i<=20
  const kind=contest?ranks[rank].toLowerCase():venues[i]||'gift'
  stage.dataset.kind=kind
  stage.style.backgroundImage='url('+(art.venues[kind]||(contest?art.banner:art.pattern))+')'
  star.src=kind==='hyper'?art.reaction:art.star
  meter.src=kind==='hyper'?art.hyper:art.applause
  big.src=r.pic
  big.getAnimations().forEach(a=>a.cancel())
  enlarge()
  const [hint,...places]=giftHistory[i]?[]:contest?[
   rank?'Win '+ranks[rank-1]+' Rank first with the same Pokémon.':'Enter at the Lilycove reception desk. No previous ribbon needed.',hall]:others[i]
  const short=contest?categories[row]+' Ribbon':r.name
  $('.aw-copy').innerHTML='<h2>'+short+'</h2>'+
   (giftHistory[i]?giftCopy(i):'<strong>'+r.text+'</strong><p>'+hint+'</p>')+
   (contest?'<p class="aw-flavor">'+flavors[row]+' Pokéblocks raise '+categories[row]+'.</p>':'')
  links.replaceChildren()
  for(const [file,name] of places)link(name,()=>api.go(file))
  $('.award-card').scrollTop=0
  rememberDevice()
 }
 function enlarge(delay=0){
  if(!reduce.matches)big.animate([{transform:'scale(.5)'},{transform:'scale(1)'}],
    {duration:4*frameMs,delay:delay*frameMs,easing:'steps(4)'})
 }
 // Use the contest turn pulse after the four-frame PokéNav zoom. Each leg
 // advances 3/256 per frame for 15 frames (sAffineAnim_ContestantsTurnBlinkEffect_1).
 const pulse=[0,45,0,45,0].map(delta=>({transform:'scale('+(1+delta/256)+')',easing:'steps(15)'}))
 function celebrate(){
  stopAward()
  big.getAnimations().forEach(a=>a.cancel())
  const hint=$('.aw-hint')
  const label=hint.querySelector('span')
  label.textContent='Replay'
  stage.classList.add('celebrating')
  const controller=new AbortController()
  const {signal}=controller
  const sound=(name,gain=1)=>selectSound(name,art.sounds,{signal,gain})
  const timer=(frames,fn)=>{
   const id=setTimeout(fn,frames*frameMs)
   signal.addEventListener('abort',()=>clearTimeout(id),{once:true})
  }
  function reset(){
   label.textContent='Celebrate'
   stage.classList.remove('celebrating')
  }
  stopAward=()=>{
   controller.abort()
   reset()
   for(const node of [big,curtain,meter,star])node.getAnimations().forEach(a=>a.cancel())
  }
  const rank=stage.dataset.kind
  const lift=['super','master','league','museum'].includes(rank)
  const delay=lift&&!reduce.matches?23:0
  if(lift){
   sound('contest_curtain_rise')
   // Task_UpdateRaiseCurtainAtRoundEnd moves seven pixels per frame.
   if(delay)curtain.animate([{transform:'translateY(0)'},{transform:'translateY(-100.625%)'}],
    {duration:delay*frameMs,easing:'steps(23)'})
  }
  // Finish the curtain lift before revealing the enlarged icon. Keep
  // browsing fast, but hold a visible response for every explicit replay.
  const brief=['normal','gift','tower','victory','market'].includes(rank)
  if(!reduce.matches){
   enlarge(delay)
   if(brief)big.animate(pulse,{delay:(delay+4)*frameMs,duration:60*frameMs})
  }
  timer(delay+(brief?64:88),reset)
  function reveal(){
   if(rank==='normal')return sound('select')
   if(rank==='gift')return sound('m_heal_bell',.45)
   if(rank==='super')return sound('applause',.38)
   if(rank==='hyper'||rank==='master'){
    const master=rank==='master'
    sound(master?'m_heal_bell':'success',.7)
    if(!reduce.matches){
     // SpriteCB_JudgeSpeechBubble and Task_SlideApplauseMeterIn/Out.
     const slide=Array.from({length:12},(_,i)=>({transform:'translateX('+Math.min(0,Math.floor(i*6.5)-70)*100/64+'%)'}))
     meter.animate([...slide,...Array(64).fill(slide[11]),...slide.reverse()],{duration:88*frameMs,easing:'steps(88)'})
     star.animate([{opacity:1},{opacity:1}],{duration:86*frameMs})
    }
    if(!master)return
    sound('applause',.7)
    if(art.sounds.contest_winner)sound('contest_winner')
    return
   }
   sound(art.sounds[rank]?rank:'success')
  }
  if(delay)timer(delay,reveal)
  else reveal()
 }
 stage.onclick=e=>{
  if(!e.detail||e.target===big||e.target.closest('.aw-hint'))celebrate()
 }
 for(const b of buttons){
  const i=+b.dataset.award
  b.onfocus=()=>select(i)
  b.onclick=()=>{b.focus({preventScroll:true});select(i)}
 }
 select(ribbon)
 panel.querySelector('[aria-pressed=true]').focus({preventScroll:true})
}
// The card is a local keepsake. Numbers are supplied by the visitor, not a save file.
const badgeNames=['Stone','Knuckle','Dynamo','Heat','Balance','Feather','Mind','Rain']
const cardKey='hoenn.trainer.v1'
let card,cardMode=false,cardPage='front',slot=0
const fields=[
 ['Name','BRENDAN',7],['IDNo.','',5],['Money','',6],['Pokédex','',3],['Time','',6],
 ['Hall of Fame debut','',9],['Link battles W/L','',11],['Pokémon trades','',5],
 ['Pokéblocks w/friends','',5],['Contests won','',5],['Battle points','',5]
]
function profile(){
 if(card)return card
 let saved
 try{saved=JSON.parse(localStorage.getItem(cardKey))}catch{}
 const stats=fields.map(([label,value,max],i)=>String(saved?.stats?.[i]??value).slice(0,max))
 if(!stats[1])stats[1]=String(crypto.getRandomValues(new Uint16Array(1))[0]).padStart(5,'0')
 card={stats,badges:(saved?.badges||0)&255,portrait:saved?.portrait===1?1:0,stars:[0,1,2,3,4].includes(saved?.stars)?saved.stars:0}
 return card
}
function remember(){
 try{localStorage.setItem(cardKey,JSON.stringify(card))}catch{card.temporary=true}
}
export function visitGym(city){
 const index=['Rustboro','Dewford','Mauville','Lavaridge','Petalburg','Fortree','Mossdeep','Sootopolis'].indexOf(city)
 if(index<0)return
 profile().badges|=1<<index
 remember()
}
export async function openCard(bridge){
 profile()
 remember()
 await openDevice(bridge,true)
}
function cardBack(){
 if(cardPage==='wallet'||cardPage==='edit')drawCard()
 else dialog.close()
}
function cardKeys(e){
 const k=e.key.toLowerCase()
 if(k==='escape'){e.preventDefault();if(!e.repeat)cardBack();return}
 if(e.target.matches('.tc-form input')&&k==='enter'){
  e.preventDefault()
  if(!e.repeat)e.target.form.requestSubmit()
  return
 }
 // Leave letters available for names and arrows for native fields.
 if(e.target.matches('.tc-form input[name=trainerName]'))return
 if(e.target.matches('input,select')&&!['a','b','s','select'].includes(k))return
 if(k==='b'){e.preventDefault();if(!e.repeat)cardBack();return}
 if(k==='m'||k==='enter'&&e.target===dialog){
  e.preventDefault()
  if(!e.repeat)$('.tc-actions [data-key=start]')?.click()
  return
 }
 if(k==='s'||k==='select'){e.preventDefault();if(!e.repeat)$('.tc-actions [data-key=select]')?.click();return}
 if(k==='a'){
  e.preventDefault()
  if(!e.repeat)$('.tc-actions [data-key=a]')?.click()
  return
 }
 if(k==='arrowleft'||k==='arrowright'){
  e.preventDefault()
  const step=k==='arrowleft'?-1:1
  if(cardPage==='wallet')wallet((slot+step+8)%8)
  else if(e.target.matches('.tc-badge'))dialog.querySelectorAll('.tc-badge')[(+e.target.dataset.slot+step+8)%8].focus()
  else if(cardPage!=='edit')drawCard(cardPage!=='back')
 }
}
menuSwipe(dialog,dir=>{
 if(!cardMode||cardPage==='edit')return
 cardKeys({key:dir===1?'ArrowRight':'ArrowLeft',target:dialog,preventDefault(){}})
 selectSound()
})
function shell(page){
 endCall?.()
 cardPage=page
 cardFit.disconnect()
 const title=page==='wallet'?'Gym Badges':page==='edit'?'Edit Card':'Trainer Card'
 dialog.setAttribute('aria-label',title)
 dialog.innerHTML='<div class="pn-page tc"><div class="pn-bar"><strong class="app-title">'+title.toUpperCase()+'</strong></div><div class="tc-stage"><div class="tc-face"></div></div><div class="tc-actions"></div></div>'
 if(page!=='edit')cardFit.observe($('.tc-stage'))
 rememberDevice()
 return $('.tc-face')
}
function action(text,fn,parent=$('.tc-actions')){
 const b=document.createElement('button')
 b.type='button'
 b.textContent=text
 b.onclick=fn
 parent.append(b)
 return b
}
const keys={a:'/interface/a.png',b:'/interface/b.png',start:'/interface/start.png',select:'/interface/select.png'}
function control(key,label,fn){
 const b=action(label,fn,key==='b'?$('.pn-bar'):$('.tc-actions'))
 const icon=document.createElement('img')
 icon.src=keys[key]
 icon.alt=''
 b.prepend(icon)
 b.dataset.key=key
 const shortcut={a:'A',b:'B',start:'M',select:'S'}[key]
 b.setAttribute('aria-keyshortcuts',shortcut)
 b.title=label+' ('+shortcut+')'
 if(key==='a'||key==='b')b.setAttribute('aria-label',shortcut+' '+label)
 return b
}
// Repeat the untouched left edge of the selected Emerald face into the margins.
const cardEdges=new Map()
function paintFace(face,src){
 face.style.backgroundImage='url('+src+')'
 if(!cardEdges.has(src)){
  const image=new Image()
  image.src=src
  cardEdges.set(src,image.decode().then(()=>{
   const edge=document.createElement('canvas')
   edge.width=1
   edge.height=image.height
   edge.getContext('2d').drawImage(image,0,0)
   return edge.toDataURL()
  }))
 }
 const stage=face.parentElement
 cardEdges.get(src).then(edge=>{stage.style.backgroundImage='url('+edge+')'}).catch(()=>cardEdges.delete(src))
}
function drawCard(reverse=false,flip=false){
 const face=shell(reverse?'back':'front')
 const {stats,stars,portrait,badges}=card
 const art=data.card
 paintFace(face,Object.values(art.faces)[stars][portrait+(reverse?2:0)])
 function line(x,y,w,text,align='left'){
  const span=document.createElement('span')
  Object.assign(span.style,{left:x+'px',top:y+'px',width:w+'px',textAlign:align})
  span.textContent=text
  face.append(span)
 }
 if(reverse){
  line(16,17,208,stats[0]+"'s TRAINER CARD",'right')
  ;['HALL OF FAME DEBUT','LINK BATTLES','POKéMON TRADES','POKéBLOCKS W/FRIENDS','WON CONTESTS W/FRIENDS','BATTLE POINTS WON'].forEach((label,i)=>{
   line(24,41+16*i,157,label)
   line(140,41+16*i,76,stats[i+5]||'--','right')
  })
 }else{
  line(128,17,96,'IDNo.'+stats[1],'center')
  line(24,41,128,'NAME: '+stats[0])
  ;['MONEY','POKéDEX','TIME'].forEach((label,i)=>{
   line(24,65+i*16,70,label)
   line(92,65+i*16,52,stats[i+2]||'--','right')
  })
  const image=document.createElement('img')
  image.src=art.portraits[portrait]
  image.alt=portrait?'May':'Brendan'
  face.append(image)
  const rank=document.createElement('i')
  rank.style.backgroundImage='url('+art.star+')'
  rank.style.width=8*stars+'px'
  face.append(rank)
  badgeNames.forEach((name,i)=>{
   const b=action('',()=>wallet(i),face)
   b.className='tc-badge'
   b.dataset.slot=i
   b.style.left=28+i*24+'px'
   b.setAttribute('aria-label',name+' Badge, '+(badges&(1<<i)?'collected':'empty'))
   if(badges&(1<<i))b.append(badge(i))
  })
 }
 if(flip&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
  face.animate([{transform:'scaleY(0)'},{transform:'scaleY(1)'}],{duration:140})
 const flipButton=control('a','Flip',()=>drawCard(!reverse,true))
 flipButton.classList.add('game-action')
 flipButton.focus()
 control('select','Badges',()=>wallet(slot))
 control('start','Edit',editCard)
 control('b','Exit',cardBack)
 if(card.temporary)line(22,144,196,'Session only','center')
}
function badge(i){
 const icon=document.createElement('i')
 icon.style.backgroundImage='url('+data.card.badges+')'
 icon.style.backgroundPosition=-16*i+'px 0'
 return icon
}
function wallet(i){
 slot=i
 const l=data.leaders[i]
 const face=shell('wallet')
 paintFace(face,Object.values(data.card.faces)[card.stars][card.portrait])
 face.innerHTML='<div class="tc-count"></div><div class="tc-leader"><img alt=""><div><strong></strong><span></span><small></small></div><i></i></div><div class="tc-slots"></div>'
 $('.tc-count').textContent='BADGES  '+badgeNames.filter((_,n)=>card.badges&(1<<n)).length+' / 8'
 $('.tc-leader strong').textContent=badgeNames[i].toUpperCase()+' BADGE'
 $('.tc-leader img').src=l.pic
 $('.tc-leader span').textContent=l.name
 $('.tc-leader small').textContent=l.city+' Gym'
 $('.tc-leader i').append(badge(i))
 badgeNames.forEach((name,j)=>{
  const b=action('',()=>wallet(j),$('.tc-slots'))
  b.append(badge(j))
  b.setAttribute('aria-label',name+' Badge')
  b.setAttribute('aria-pressed',j===i)
  if(!(card.badges&(1<<j)))b.className='missing'
  if(j===i)b.focus()
 })
 control('select',card.badges&(1<<i)?'Remove':'Collect',()=>{card.badges^=1<<i;remember();wallet(i)})
 const gym=api.areas.find(a=>a.name===l.city+' Gym')
 control('a','Visit Gym',()=>{dialog.close();api.enter(gym)}).disabled=!gym
 control('b','Card',()=>drawCard())
}
function editCard(){
 const face=shell('edit')
 const form=document.createElement('form')
 form.className='tc-form'
 face.append(form)
 const inputs=fields.map(([name,value,max],i)=>{
  const row=document.createElement('label')
  row.textContent=name
  const input=document.createElement('input')
  input.maxLength=max
  input.value=card.stats[i]
  input.autocomplete='off'
  if(i===0){input.name='trainerName';input.required=true}
  else{
   input.pattern=i===4?'[0-9]{1,3}:[0-5][0-9]':i===5?'[0-9]{1,3}:[0-5][0-9]:[0-5][0-9]':i===6?'[0-9]{1,5}/[0-9]{1,5}':'[0-9]+'
   input.placeholder=({4:'0:00',5:'0:00:00',6:'0/0'})[i]||'--'
  }
  row.append(input)
  form.append(row)
  return input
 })
 function picker(label,options,index){
  const row=document.createElement('label')
  row.textContent=label
  const select=document.createElement('select')
  options.forEach(name=>select.add(new Option(name)))
  select.selectedIndex=index
  row.append(select)
  form.prepend(row)
  return select
 }
 const rank=picker('Card',['Green','Bronze','Copper','Silver','Gold'],card.stars)
 const pic=picker('Trainer',['Brendan','May'],card.portrait)
 pic.onchange=()=>{if(['BRENDAN','MAY'].includes(inputs[0].value))inputs[0].value=pic.value.toUpperCase()}
 form.onsubmit=e=>{
  e.preventDefault()
  for(const [i,max] of [[1,65535],[3,386]]){
   inputs[i].setCustomValidity(+inputs[i].value>max?'Maximum '+max:'')
   inputs[i].oninput=()=>inputs[i].setCustomValidity('')
   if(!inputs[i].reportValidity())return
  }
  card.stats=inputs.map(input=>input.value.trim().toUpperCase())
  card.stats[0] ||= pic.value.toUpperCase()
  card.stats[1]=card.stats[1].padStart(5,'0')
  card.portrait=pic.selectedIndex
  card.stars=rank.selectedIndex
  remember()
  drawCard()
 }
 let statsPage=false
 function page(next){
  statsPage=next
  for(const [n,row] of [...form.children].entries())row.hidden=(n>=7)!==statsPage
  toggle.lastChild.textContent=statsPage?'Profile':'Stats'
 }
 for(const [i,input] of inputs.entries())input.oninvalid=()=>page(i>=5)
 control('a','Save',()=>form.requestSubmit())
 const toggle=control('select','Stats',()=>{
  page(!statsPage)
  toggle.focus()
 })
 control('b','Cancel',()=>drawCard())
 page(false)
 pic.focus()
}
