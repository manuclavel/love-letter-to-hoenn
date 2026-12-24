const assert=require('node:assert/strict')
const {chromium}=require('playwright')
;(async()=>{
 const worker=(await import('../worker/bugs.mjs')).default
 const origin='https://lovelettertohoenn.pages.dev'
 const images=new Map(),reports=[]
 const env={GITHUB_TOKEN:'test-only',TURNSTILE_SECRET:'secret',TURNSTILE_SITE_KEY:'test',BUG_IMAGES:images}
 images.put=images.set
 const post=body=>worker.fetch(new Request(origin+'/api/bugs',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),env)
 const browser=await chromium.launch({channel:'chrome'})
 try{
  let rejectNext=false
  global.fetch=async (url,options)=>{
   if(url.includes('siteverify'))return Response.json({success:options.body.get('response')==='verified',action:'report_bug',hostname:new URL(origin).hostname})
   assert.equal(url,'https://api.github.com/repos/manuclavel/love-letter-to-hoenn/issues')
   if(rejectNext){
    rejectNext=false
    return Response.json({message:'Temporary outage'},{status:503})
   }
   reports.push(JSON.parse(options.body))
   return Response.json({number:123},{status:201})
  }
  assert.equal((await post({})).status,400)
  const p=await browser.newPage()
  p.setDefaultTimeout(5000)
  p.on('pageerror',err=>{console.error(err);process.exitCode=1})
  await p.route('https://challenges.cloudflare.com/**',r=>r.fulfill({contentType:'text/javascript',body:'window.turnstile={render:(el,opt)=>{opt.callback("verified");return 1},remove(){}}'}))
  await p.route('**/api/bugs',async r=>{
   if(r.request().method()==='GET')return r.fulfill({json:{siteKey:'test'}})
   const payload=r.request().postDataJSON()
   assert.equal((await post({...payload,publicReport:false})).status,400)
   assert.equal((await post({...payload,token:'invalid'})).status,403)
   const result=await post(payload)
   return r.fulfill({status:result.status,json:await result.json()})
  })
  for(const width of [1150,360]){
   await p.setViewportSize({width,height:730})
   await p.goto('http://127.0.0.1:8767/',{waitUntil:'domcontentloaded'})
   await p.click('#menu-trigger')
   await p.click('#open-bug')
   assert(await p.isVisible('#bug-report'))
   await p.selectOption('#bug-category',{index:1})
   await p.fill('#bug-description','Clipped trees near @example')
   await p.click('#bug-mark')
   await p.click('#bug-marking button')
   assert(await p.isHidden('#bug-pin'))
   await p.click('#bug-mark')
   const box=await p.locator('#scene').boundingBox()
   await p.mouse.click(box.x+box.width/2,box.y+box.height/2)
   await p.waitForSelector('#bug-pin')
   const sample=await p.screenshot()
   await p.setInputFiles('#bug-file',{name:'sample.png',mimeType:'image/png',buffer:sample})
   await p.waitForSelector('#bug-photo img')
   await p.click('#bug-send')
   assert(await p.isDisabled('#bug-send'))
   await p.click('#bug-edit-again')
   assert.equal(await p.inputValue('#bug-description'),'Clipped trees near @example')
   await p.click('#bug-send')
   await p.check('#bug-consent')
   await p.click('#bug-close')
   if(!await p.isVisible('#open-bug'))await p.click('#menu-trigger')
   await p.click('#open-bug')
   assert(await p.isVisible('#bug-description'))
   assert(!await p.isChecked('#bug-consent'))
   await p.click('#bug-send')
   assert(await p.isDisabled('#bug-send'))
   await p.check('#bug-consent')
   assert(await p.locator('#bug-report').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
   const before=images.size
   rejectNext=true
   await p.click('#bug-send')
   await p.waitForFunction(()=>document.querySelector('#bug-status').textContent.includes('GitHub could not accept'))
   assert.equal(images.size,before,'rejected issues must not leave uploaded screenshots')
   assert(await p.isVisible('#bug-photo img'))
   assert.equal(await p.inputValue('#bug-description'),'Clipped trees near @example')
   await p.click('#bug-send')
   await p.waitForSelector('#bug-link[href$="/123"]')
   const {body}=reports.at(-1)
   assert(body.includes('world tile')&&!body.includes('@example'))
   const url=body.match(/https:.*\.jpg/)[0]
   const res=await worker.fetch(new Request(url),env)
   assert.equal(res.headers.get('content-type'),'image/jpeg')
   assert((await res.arrayBuffer()).byteLength>100)
   console.log(width,'passed')
  }
  assert.equal(reports.length,2)
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
