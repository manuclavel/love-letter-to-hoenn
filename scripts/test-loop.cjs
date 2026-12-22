const {chromium}=require('playwright')
;(async()=>{
let b=await chromium.launch({channel:'chrome',headless:true})
try{
let p=await b.newPage()
await p.addInitScript(()=>{
 window.AudioContext=class extends AudioContext {
 createBufferSource(){
 const s=super.createBufferSource(),start=s.start.bind(s)
 s.start=(...args)=>{
 const {buffer,loopStart,loopEnd}=s
 if(!s.loop){ window.rendered=Promise.resolve("once");return start(...args) }
 window.rendered=(async()=>{
 const ctx=new OfflineAudioContext(2,88200,44100)
 const node=ctx.createBufferSource()
 Object.assign(node,{buffer,loop:true,loopStart,loopEnd})
 node.connect(ctx.destination)
 node.start(0,loopEnd-1)
 const out=await ctx.startRendering()
 return [0,1].map(c=>{
 const y=out.getChannelData(c),x=buffer.getChannelData(c)
 let max=0
 for(let j=0;j<y.length;j++){
 const i=j<44100? Math.round(loopEnd*44100)-44100+j:Math.round(loopStart*44100)+j-44100
 max=Math.max(max,Math.abs(y[j]-x[i]))
 }
 return max
 })
 })()
 return start(...args)
 };return s
 }
 }
})
p.on('pageerror',console.error)
await p.goto('http://127.0.0.1:'+(process.env.PORT||8765))
await p.waitForSelector('nav button')
const tracks=await p.evaluate(async()=>await (await fetch('/tracks')).json())
if (!process.env.PORT)require('node:assert').equal(tracks.length,136)
for(let i=0;i<tracks.length;i++){
 await p.evaluate(()=>window.rendered=null)
 await p.locator('nav button').nth(i).click()
 await p.waitForFunction(()=>!!window.rendered,null,{timeout:8000})
 const errors=await p.evaluate(()=>window.rendered)
 console.log(await p.locator("h2").innerText(),errors)
 require("node:assert").deepStrictEqual(errors,tracks[i].period?[0,0]:'once')
}
}finally{await b.close()}
})()
