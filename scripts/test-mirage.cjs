const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1080,height:720},reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  const url='http://127.0.0.1:8767/'
  await p.route(url,async route=>{
   const res=await route.fetch()
   const hook=`window.checkMirage=()=>{
    // Observe the actual terrain drawn to the world canvas, even when
    // Route 130 occupies only a few pixels in the regional overview.
    const expected=moving&&z>=.14&&landscape(island,clock)||island.img
    const drawImage=pen.drawImage
    let found=false
    pen.drawImage=function(image,...args){
     if(image===expected)found=true
     return drawImage.call(this,image,...args)
    }
    try{draw()}finally{pen.drawImage=drawImage}
    return {found,animated:expected!==island.img,berry:visible.some(o=>o.title==='Liechi Berry')}
   }`
   await route.fulfill({response:res,body:(await res.text()).replace('</script>',hook+'</script>')})
  })
  const check=async(animated=false,berry=false)=>{
   const actual=await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(checkMirage()))))
   assert.deepEqual(actual,{found:true,animated,berry})
  }
  await p.goto(url)
  await p.waitForFunction(()=>window.checkMirage)
  await check()
  assert.equal(await p.locator('#mirage').count(),0)
  assert.equal(await p.locator('#place option[value="MirageIsland"]').evaluate(o=>o.parentElement.label),'Islands and Sky Pillar')
  await p.evaluate(()=>location.hash='Route130')
  await p.waitForFunction(()=>document.querySelector('#place').value==='MirageIsland')
  await check(false,true)
  const track=await p.textContent('#track')
  await p.evaluate(()=>location.hash='MirageIsland')
  await p.reload()
  await p.waitForFunction(()=>document.querySelector('#place').value==='MirageIsland')
  assert.equal(await p.textContent('#track'),track)
  await check(false,true)
  await p.click('#motion')
  await check(true,true)
  await p.click('#fill')
  await check(true,true)
  await p.click('#motion')
  await check(false,true)
  await p.click('#fit')
  await check()
  await p.fill('#volume','0')
  await p.selectOption('#place',{label:'Route 130'})
  await check(false,true)
  await p.selectOption('#place','MirageIsland')
  await check(false,true)
  assert.equal(await p.textContent('#track'),track)
  assert.deepEqual(errors,[])
  console.log('Permanent Mirage Island verified on overview, reload, links, fill and motion settings.',track)
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
