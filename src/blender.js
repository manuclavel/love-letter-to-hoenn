// Local play, ported from Emerald's berry_blender.c. One step = one GBA VBlank.
const starts=[32,224,96,160]
const seats=[[1,2],[1,2,3],[0,1,2,3]]
const teams=[['MISTER'],['DUDE','LASSIE'],['MISS','LADDIE','LASSIE'],['MASTER']]
const BEST=1,GOOD=2,MISS=3,DELAY=4
export function lineup(berry,team){
 const n=teams[team].length+1
 const flavor=berry===42?0:berry%5
 const others=team===3?[(berry>=30&&berry<35?25:30)+flavor]:
  (berry<5?[4,3,2]:[0,2,3]).map(k=>(flavor+k)%5)
 return ['YOU',...teams[team]].map((name,i)=>({
  name,berry:i?others[i-1]:berry,seat:seats[n-2][i],scores:[0,0,0],flash:99
 }))
}
export function proximity(angle,seat){
 const delta=(angle>>>8)+24-starts[seat]
 return delta>=20&&delta<28?BEST:delta>=0&&delta<48?GOOD:MISS
}
// Stock game (without BUGFIX) overwrites opponent 1's early best hits.
export function npc(i,speed,r){
 if(i===1){
  if(speed<500)return GOOD
  if(speed<1500)return r>80?BEST:r>=21?GOOD:r<10?DELAY:0
  return r>90?BEST:r>=71?GOOD:r<30?DELAY:0
 }
 if(i===2)return speed<500?(r>66?BEST:GOOD):r>65?BEST:r>40?GOOD:r<10?DELAY:0
 return speed<500?(r>88?BEST:GOOD):r>60?BEST:r>55?GOOD:r<5?DELAY:0
}
function countdown(){
 const frames=[]
 for(let id=3;id>=0;id--){
  let y=id===3||!id?0:-16,stop=id?88:92
  const add=()=>frames.push([id,y-(id?16:20)])
  do{y+=8;add()}while(y<=stop)
  y=stop
  frames.pop();add();frames.at(-1).push(true)
  for(let i=0;i<21;i++)add()
  while(y<176){y+=4;add()}
 }
 return frames
}
const numbers=countdown()
export class Round{
 constructor(berry,team,seed=Math.random()*4294967296){
  this.seed=seed>>>0
  this.players=lineup(berry,team)
  this.n=this.players.length
  this.start=this.n===4?0:0xc000
  this.angle=this.start
  this.time=0
  this.speed=128
  this.fill=this.target=this.peak=this.rpm=0
  this.shake=[0,0]
  this.effects=[]
  this.phase='throw'
  this.frame=0
 }
 random(){
  this.seed=(Math.imul(this.seed,0x41c64e6d)+0x6073)>>>0
  return this.seed>>>16
 }
 hit(player,cmd){
  this.cue?.([null,'ice_stairs','success','failure'][cmd])
  const n=this.n,fast=this.speed>=1500
  if(cmd===MISS)this.speed=Math.max(128,this.speed-Math.floor(256/n))
  else{
   this.speed+=Math.floor((cmd===BEST?(fast?128:384):(fast?0:256))/n)
   if(cmd===BEST&&fast)this.shudder(Math.floor(this.speed/100)-10)
   this.target+=Math.floor(this.speed/(cmd===BEST?55:70))
   if(cmd===BEST)this.target=Math.min(1000,this.target)
  }
  player.scores[cmd-1]=Math.min(999,player.scores[cmd-1]+1)
  this.effects.push({age:0,cmd,seat:player.seat})
  for(let k=1+this.random()%2;k;k--){
   const a=((this.angle+this.random()%20)&255)*Math.PI/128
   this.effects.push({age:0,x:120+Math.trunc(64*Math.cos(a)),y:80+Math.trunc(64*Math.sin(a)),
    dx:16-this.random()%32,dy:16-this.random()%32})
  }
 }
 shudder(size){
  this.shake=this.shake.map(v=>v||this.random()%size-Math.floor(size/2))
 }
 opponent(p,i){
  const delta=(((this.angle>>>8)+24)&255)-starts[p.seat]
  const inside=i===1?proximity(this.angle,p.seat)===BEST:delta>20&&delta<40
  if(inside&&!p.inside){
   const cmd=p.name==='MASTER'?BEST:npc(i,this.speed,Math.floor(this.random()/655))
   if(cmd===DELAY)p.delay=6
   else p.cmd=cmd
  }
  p.inside=inside
  if(p.delay&&!--p.delay)p.cmd=MISS
 }
 step(pressed=false){
  if(this.phase==='done')return
  const f=this.frame++
  if(this.phase==='throw'){
   const i=Math.floor(f/62),player=this.players[i]
   if(!player){
    this.cue?.('fall');this.phase='land';this.frame=0;this.angle=(this.start-0x5800)&65535
    return
   }
   const right=player.seat&1,lower=player.seat>=2
   if(f%62===0)this.fruit={x:right?250:-10,y:lower?140:20,target:lower?140:20,up:10,bounce:10,id:player.berry}
   const b=this.fruit
   if(!b)return
   b.x+=right?-2:2
   b.target+=lower?-1:1
   b.y+=(lower?-1:1)-b.up--
   b.age=f%62+1
   b.spin=(right?3:-3)*b.age
   if(b.target<b.y){b.up=--b.bounce;if(b.bounce===6)this.fruit=null;else this.cue?.('ball_tray_exit')}
   return
  }
  if(this.phase==='land'){
   if(f===43)this.cue?.('truck_door')
   if(f<44)this.angle=(this.angle+512)&65535
   else if(f<63){
    const old=this.shake
    this.shudder(f<53?16:8)
    this.shake=this.shake.map((v,i)=>old[i]?v-Math.sign(v):v)
   }else{this.shake=[0,0];this.phase='count';this.frame=0}
   return
  }
  if(this.phase==='count'){
   this.number=numbers[f]
   if(this.number?.[2])this.cue?.(this.number[0]?'ball_bounce_1':'pin')
   if(f>=numbers.length+4){this.phase='play';this.frame=0}
   return
  }
  this.effects=this.effects.filter(e=>++e.age<(e.cmd?20:19))
  this.angle=(this.angle+this.speed)&65535
  if(this.phase==='stop'){
   if(f>0)this.speed=Math.max(0,this.speed-32)
   if(!this.speed)this.phase='done'
   return
  }
  this.time++
  const me=this.players[0]
  me.flash++
  if(pressed){me.flash=0;me.cmd=proximity(this.angle,me.seat)}
  if(this.time%6===0&&this.speed>128)this.speed--
  for(const p of this.players)if(p.cmd){this.hit(p,p.cmd);p.cmd=0}
  if(this.fill<this.target)this.fill+=2
  this.rpm=Math.floor(360000*this.speed/65536)
  this.peak=Math.max(this.peak,this.rpm)
  this.shake=this.shake.map(v=>v-Math.sign(v))
  if(this.fill>=1000){this.phase='stop';this.frame=0}
  else for(let i=1;i<this.n;i++)this.opponent(this.players[i],i)
 }
}

let sprites
async function images(){
 const art={}
 await Promise.all(['game','berries','disc','outer'].map(async name=>{
  const img=art[name]=new Image()
  img.src='/berries/'+name+'.png'
  await img.decode()
 }))
 return art
}
function paint(ctx,art,r,still){
 const {game,berries,disc,outer}=art
 const draw=(img,sx,sy,w,h,x,y,flipX=false,flipY=false,angle=0,scale=1)=>{
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(-angle*Math.PI/128)
  ctx.scale(flipX?-scale:scale,flipY?-scale:scale)
  ctx.drawImage(img,sx,sy,w,h,-w/2,-h/2,w,h)
  ctx.restore()
 }
 ctx.fillStyle='#100839'
 ctx.fillRect(0,0,240,160)
 ctx.save()
 if(!still)ctx.translate(-r.shake[0],-r.shake[1])
 const falling=r.phase==='land'&&r.frame<44
 function center(){
  draw(disc,0,0,disc.width,disc.height,120,80,false,false,r.angle>>>8,falling?256/(80+r.frame*4):1)
 }
 if(!falling&&r.phase!=='throw')center()
 ctx.drawImage(outer,0,0)
 if(falling)center()
 for(let seat=0;seat<4;seat++){
  const p=r.players.find(p=>p.seat===seat)
  const right=seat&1,lower=seat>=2
  const active=p&&r.phase!=='throw'&&!falling
  const frame=!active?0:p.flash<2?3:p.flash<7?2:p.flash<10?3:1
  draw(game,0,32*frame,32,32,right?168:72,lower?128:32,!right,!lower)
  if(active){
   ctx.font='16px Emerald, monospace'
   ctx.textAlign='center'
   ctx.textBaseline='middle'
   ctx.fillStyle=p.name==='YOU'?'#d63021':'#626262'
   ctx.fillText(p.name,right?204:36,lower?104:56,56)
  }
 }
 for(let i=0;i<8;i++){
  const part=Math.max(0,Math.min(8,Math.floor(r.fill*64/1000)-8*i))
  ctx.drawImage(game,64+8*part,72,8,16,88+8*i,0,8,16)
 }
 const digits=String(r.rpm).padStart(5,'0')
 for(let i=0;i<5;i++)ctx.drawImage(game,64+8*Number(digits[i]),96,8,8,96+i*8+(i>=3?8:0),136,8,8)
 ctx.restore()
 const b=r.fruit
 if(b)draw(berries,b.id*48,0,48,48,b.x,b.y,false,false,b.spin,1-b.age/256)
 if(r.number){
  const [id,y]=r.number
  if(id)draw(game,32,(id-1)*32,32,32,120,y)
  else draw(game,64,0,64,32,120,y)
 }
 for(const e of r.effects){
  const t=e.age
  if(e.cmd){
   const best=e.cmd===BEST
   const frame=best?2+(Math.floor(t/4)%2):e.cmd===MISS?1:0
   draw(game,128,16*frame,16,16,e.seat&1?158:82,(e.seat>=2?118:42)-(best?Math.min(12,t*2):Math.floor(t/3)),e.cmd===MISS)
  }else if(!still){
   const tile=t<3?0:t<7?1:t<12?3:t<16?1:0
   draw(game,144,8*tile,8,8,e.x+Math.trunc(e.dx*t/8),e.y+Math.trunc(e.dy*t/8))
  }
 }
}

// A separate graph lets the map retain its exact playback position.
function roundAudio(signal){
 const ctx=new AudioContext({sampleRate:44100})
 const volume=document.getElementById('volume')
 const output=ctx.createGain()
 output.gain.value=Number(volume?.value??.45)
 output.connect(ctx.destination)
 volume?.addEventListener('input',()=>output.gain.setTargetAtTime(+volume.value,ctx.currentTime,.015),{signal})
 const clips={}
 let motor,music,playing=false,cycling
 function source(buffer,level,loop=false){
  const node=ctx.createBufferSource(),gain=ctx.createGain()
  gain.gain.value=level
  node.buffer=buffer
  node.loop=loop
  node.connect(gain).connect(output)
  return node
 }
 function cue(name){
  if(!clips[name]||signal.aborted)return
  const node=source(clips[name],name==='ball_tray_exit'?.14:.4)
  node.start()
 }
 function startMusic(){
  if(!playing||!clips.music||music||signal.aborted)return
  music=source(clips.music,.58,true)
  music.loopStart=cycling.start/44100
  music.loopEnd=(cycling.start+cycling.period)/44100
  music.start()
 }
 async function load(){
  const response=await fetch('/berries/sounds.json',{signal})
  if(!response.ok)throw Error('Missing Blender sounds')
  const pack=await response.json()
  cycling=pack.cycling
  delete pack.cycling
  for(const [name,[rate,raw]] of Object.entries(pack)){
   const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0))
   const values=new Int16Array(bytes.buffer)
   const buffer=ctx.createBuffer(1,values.length,Math.round(rate))
   buffer.copyToChannel(Float32Array.from(values,v=>v/32768),0)
   clips[name]=buffer
  }
  fetch('/1-35.flac',{signal}).then(r=>r.arrayBuffer()).then(b=>ctx.decodeAudioData(b)).then(buffer=>{
   clips.music=buffer
   startMusic()
  }).catch(e=>{if(!signal.aborted)console.warn('Cycling track unavailable',e)})
 }
 signal.addEventListener('abort',()=>{
  ctx.close()
  document.dispatchEvent(new Event('blender-end'))
 },{once:true})
 document.dispatchEvent(new Event('blender-start'))
 const ready=Promise.all([ctx.resume(),load()]).catch(e=>{
  if(!signal.aborted)console.warn('Blender audio unavailable',e)
 })
 return {ready,cue,pause:on=>on?ctx.suspend():ctx.resume(),update(round){
  if(round.phase==='play'&&!motor&&clips.berry_blender){
   playing=true
   motor=source(clips.berry_blender,.17,true)
   motor.start()
   startMusic()
  }
  if(motor){
   // m4a pitch units are 1/256 semitone.
   motor.playbackRate.setTargetAtTime(2**((round.speed-128)/1536),ctx.currentTime,.012)
   if(music)music.playbackRate.value=round.phase==='play'&&round.speed>1500?1+Math.floor((round.speed-750)/20)/256:1
  }
 }}
}

export function play(panel,round,finish,leave){
 const controller=new AbortController(),{signal}=controller
 let audio
 try{audio=roundAudio(signal);round.cue=audio.cue}catch(e){console.warn('Blender audio unavailable',e)}
 const q=s=>panel.querySelector(s)
 panel.innerHTML='<div class="game-tip" role="status">Loading Blender…</div><canvas class="blend-game" width="240" height="160" aria-label="Berry Blender"></canvas><div class="controls"><button class="action">A　Hit</button><button>Pause</button><button>Quit</button></div><div class="game-score"></div>'
 const tip=q('.game-tip'),canvas=q('canvas'),ctx=canvas.getContext('2d')
 const [hit,pause,quit]=panel.querySelectorAll('button')
 const score=q('.game-score')
 const side=round.n===4?'upper left':'upper right'
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches
 let last=0,acc=0,pressed=false,paused=false,frame,art
 const stop=()=>{controller.abort();cancelAnimationFrame(frame)}
 function status(){
  const p=round.players[0]
  const message=paused?'Paused':round.phase==='play'?'Tap when the needle reaches your '+side+' arrow.':
   round.phase==='stop'||round.phase==='done'?'Finishing…':'Your arrow is at the '+side+'.'
  if(tip.textContent!==message)tip.textContent=message
  const line='Best '+p.scores[0]+'　Good '+p.scores[1]+'　Miss '+p.scores[2]+'　Peak '+(round.peak/100).toFixed(2)
  if(score.textContent!==line)score.textContent=line
 }
 function toggle(){
  paused=!paused;audio?.pause(paused);last=0;pressed=false
  pause.textContent=paused?'Resume':'Pause'
  status()
 }
 function press(){if(!paused&&round.phase==='play')pressed=true}
 for(const el of [canvas,hit])el.onpointerdown=e=>{if(e.button===0){e.preventDefault();press()}}
 hit.onclick=e=>{if(!e.detail)press()}
 pause.onclick=toggle
 quit.onclick=()=>{stop();leave()}
 pause.disabled=true
 document.addEventListener('keydown',e=>{
  if(e.key===' '||e.key.toLowerCase()==='a'){
   e.preventDefault()
   if(!e.repeat)press()
  }
 },{signal})
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&!paused)toggle()},{signal})
 // Run the simulation independently of the display refresh rate.
 function tick(now){
  if(!paused){
   acc+=Math.min(250,last?now-last:0)*16777216/280896000
   while(acc>=1){
    round.step(pressed)
    pressed=false
    acc--
   }
   audio?.update(round)
   paint(ctx,art,round,still)
   status()
   if(round.phase==='done'){stop();finish(round);return}
  }
  last=now
  frame=requestAnimationFrame(tick)
 }
 sprites??=images()
 Promise.all([sprites,audio?.ready]).then(([loaded])=>{
  if(signal.aborted)return
  art=loaded
  pause.disabled=false
  ctx.imageSmoothingEnabled=false
  hit.focus({preventScroll:true})
  frame=requestAnimationFrame(tick)
 }).catch(()=>{
  sprites=null
  if(!signal.aborted)tip.textContent='Blender artwork unavailable. Quit and retry.'
 })
 return stop
}
