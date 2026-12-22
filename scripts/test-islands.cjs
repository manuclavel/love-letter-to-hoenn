const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({viewport:{width:1080,height:720},reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(8000)
  const check=async(label,track,silent,detail=false)=>{
   await p.waitForFunction(name=>document.querySelector('#place option:checked')?.textContent===name,label)
   assert.equal(await p.textContent('#track'),track)
   assert.equal(await p.isDisabled('#lines'),detail)
   assert.equal(await p.isDisabled('#play'),Boolean(silent))
   if(silent){
    assert.equal(await p.textContent('#artist'),silent)
    assert.equal(await p.getAttribute('#play','aria-label'),'Play')
   }
   assert.equal(await p.isVisible('#mirage'),false)
  }
  const go=hash=>p.evaluate(name=>location.hash=name,hash)
  const visit=name=>p.locator('#excursions').getByRole('button',{name,exact:true}).click()
  await p.goto('http://127.0.0.1:8767/#BirthIsland')
  await check('Birth Island · Deoxys','Birth Island','No background music')
  assert.equal(await p.locator('#excursions button').count(),0)
  await p.fill('#volume','0')
  await go('FarawayIsland')
  await check('Faraway Island','Abandoned Ship')
  await visit('Forest · Mew')
  await check('Faraway Island · Forest · Mew','Abandoned Ship',null,true)
  assert.equal(await p.getAttribute('#play','aria-label'),'Pause')
  await visit('← Faraway Island')
  await check('Faraway Island','Abandoned Ship')
  await go('SkyPillar')
  await check('Sky Pillar','Mt. Chimney')
  assert.equal(await p.locator('#excursions button').count(),0)
  const missing='Recording unavailable'
  await go('NavelRock')
  await check('Navel Rock','Sevii Islands',missing)
  for(const portal of ['Summit · Ho-Oh','Depths · Lugia']){
   await visit(portal)
   await check('Navel Rock · '+portal,'Mt. Moon',missing,true)
  }
  await visit('← Navel Rock')
  await check('Navel Rock','Sevii Islands',missing)
  await p.selectOption('#place',{label:'Faraway Island · Forest · Mew'})
  await check('Faraway Island · Forest · Mew','Abandoned Ship',null,true)
  await p.keyboard.press('Escape')
  assert.equal(await p.isDisabled('#lines'),false)
  assert.equal(await p.locator('#excursions button').count(),0)
  assert.deepEqual(errors,[])
  console.log('Island links, encounters, return controls and player states passed.')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
