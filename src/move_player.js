// Native 240 × 160 RGB565 frames and stereo PCM captured by the local mGBA worker.
// The audio clock drives frame selection, including after a loop or a slow paint.
export function battlePlayer(canvas,button,note){
 const g=canvas.getContext('2d',{alpha:false})
 const image=g.createImageData(240,160)
 const pixels=new Uint32Array(image.data.buffer)
 const lut=new Uint32Array(65536)
 for(let v=0;v<65536;v++){
  const r=v>>11,b=v&31,green=v>>5&63
  lut[v]=0xff000000|((b<<3|b>>2)<<16)|((green<<2|green>>4)<<8)|(r<<3|r>>2)
 }
 let ctx,source,gain,clip,video,fps,frames,raf,last,request
 function paint(i){
  if(i===last)return
  last=i
  for(let j=0,k=i*38400;j<38400;j++)pixels[j]=lut[video[k+j]]
  g.putImageData(image,0,0)
 }
 function stop(){
  cancelAnimationFrame(raf)
  if(source){source.onended=null;source.stop();source.disconnect();source=null}
  button.textContent='A  Replay'
 }
 function dispose(){
  request?.abort()
  stop()
  if(ctx)ctx.close()
  clip=video=null
 }
 function play(){
  if(!clip)return
  if(source)return stop()
  ctx.resume()
  source=ctx.createBufferSource()
  source.buffer=clip
  source.connect(gain)
  source.onended=()=>{paint(frames-1);stop()}
  const start=ctx.currentTime
  source.start(start)
  button.textContent='A  Stop'
  function tick(){
   if(!source)return
   gain.gain.value=Number(document.querySelector('#volume')?.value??.45)
   const elapsed=Math.max(0,ctx.currentTime-start)
   paint(Math.min(frames-1,Math.floor((elapsed%clip.duration)*fps)))
   raf=requestAnimationFrame(tick)
  }
  tick()
 }
 button.onclick=play
 async function load(url){
  request?.abort()
  stop()
  last=-1
  video=clip=null
  button.disabled=true
  canvas.hidden=true
  note.textContent='Preparing battle…'
  const {signal}=request=new AbortController()
  try{
   if(!ctx){
    ctx=new AudioContext()
    gain=ctx.createGain()
    gain.connect(ctx.destination)
   }
   ctx.resume()
   // Debounce consecutive changes before starting a new emulator process.
   if(url.startsWith('/move-preview/'))await new Promise(resolve=>setTimeout(resolve,250))
   if(signal.aborted)return
   let r=await fetch(url,{signal})
   if(r.status===503&&!signal.aborted){
    note.textContent='Still preparing this pairing…'
    r=await fetch(url,{signal})
   }
   if(!r.ok)throw Error('Missing capture')
   const bytes=await new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()
   if(signal.aborted)return
   const info=new DataView(bytes)
   frames=info.getUint32(0,true)
   fps=info.getFloat64(4,true)
   const rate=info.getFloat64(12,true)
   video=new Uint16Array(bytes,20,frames*38400)
   const samples=new Int16Array(bytes,20+video.byteLength)
   clip=ctx.createBuffer(2,samples.length/2,rate)
   for(let c=0;c<2;c++){
    const channel=clip.getChannelData(c)
    for(let i=0;i<channel.length;i++)channel[i]=samples[2*i+c]/32768
   }
   paint(0)
   canvas.hidden=false
   note.textContent=''
   button.disabled=false
   button.textContent='A  Play'
  }catch(err){
   if(!signal.aborted)note.textContent='Preview unavailable. Try the original pairing or reopen the local map.'
  }
 }
 return {dispose,load,play}
}
