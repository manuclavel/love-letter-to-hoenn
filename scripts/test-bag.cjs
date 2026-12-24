const {chromium}=require('playwright')
;(async()=>{const b=await chromium.launch({channel:'chrome'})
try{
const p=await b.newPage({viewport:{width:1100,height:840},reducedMotion:'reduce',hasTouch:true})
p.setDefaultTimeout(12000)
p.on('pageerror',e=>{console.error(e);process.exitCode=1})
p.on('response',r=>{if(r.status()>=400)console.log(r.url())})
await p.route('http://127.0.0.1:8767/',async route=>{
 const response=await route.fetch()
 await route.fulfill({response,body:(await response.text()).replace("fit();info();setMotion(moving)",`window.openBerry=()=>bag.open('CHERI_BERRY',true)
window.audit=async()=>{
 const bad=[]
 if(bagData.sites.length!==258)throw Error('Check pickup coverage')
 for(const [file,x,y,id,secret] of bagData.sites){
  const area=areas.find(a=>a.file===file)
  if(!area){bad.push(['absent',file]);continue}
  visitItem({area,x,y,secret,item:{id,i:bagData.items.findIndex(r=>r.id===id)}})
  if(detail?.indoor&&!detail.ready)await loadMap(detail)
  await new Promise(requestAnimationFrame)
  draw()
  const pick=visible.find(v=>v.item===id&&!!v.marker===secret&&v.l>=0&&v.t>=0&&v.l<W&&v.t<H)
  if(!pick||actorAt(pick.l+pick.w/2,pick.t+pick.h/2)?.item!==id)bad.push([file,x,y,id,secret,!!pick])
 }
 return bad
}
fit();info();setMotion(moving)`)})
})
await p.goto('http://127.0.0.1:8767/')
await p.waitForSelector('#startup',{state:'hidden',timeout:25000})
const failures=await p.evaluate(()=>window.audit())
require('node:assert/strict').deepEqual(failures,[])
await p.keyboard.press('i')
require('node:assert/strict').equal(await p.locator('#finder-status,.finder,[data-action=itemfinder]').count(),0)
await p.keyboard.press('g')
await p.waitForSelector('#bag[open]')
for(const n of [139,12,58,57]){
 require('node:assert/strict').equal(await p.locator('.bag-list button').count(),n)
 await p.keyboard.press('ArrowRight')
}
await p.fill('#bag input[type=search]','cheri')
require('node:assert/strict').equal(await p.locator('.bag-list button').count(),0)
await p.click('.bag-close')
await p.evaluate(()=>window.openBerry())
await p.waitForSelector('.tag-art')
require('node:assert/strict').match(await p.locator('.tag-art strong').textContent(),/CHERI/)
console.log('All mapped pickup targets and four Bag pockets passed')
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
