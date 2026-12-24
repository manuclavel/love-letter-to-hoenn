// Run with the local map server. Compare actual open menus at identical viewport sizes.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({reducedMotion:'reduce'})
  await p.goto('http://127.0.0.1:8767/')
  p.setDefaultTimeout(5000)
  const frames=new Map()
  for(const name of ['dex','moves','bag']){
   await p.click('#menu-trigger')
   await p.click('#open-'+name)
   const dialog=p.locator('dialog.directory[open]')
   await dialog.locator('.app-title').waitFor()
   const active=dialog.locator('.dex-row[aria-selected=true],.mv-list button[aria-current],.bag-list button[aria-pressed=true]')
   await active.waitFor()
   const slider=dialog.locator('.directory-slider')
   await slider.waitFor()
   for(const [width,height] of [[1366,800],[740,800],[690,720],[844,390],[568,320],[320,568],[390,844]]){
    await p.setViewportSize({width,height})
    assert.ok(await active.evaluate(el=>{
     const style=getComputedStyle(el)
     return style.backgroundColor==='rgb(198, 239, 214)'&&style.backgroundImage.includes('arrow.png')
    }),name+' selection at '+width)
    if(width===390||width===1366){
     const track=await slider.boundingBox()
     const x=track.x+track.width/2
     await p.mouse.move(x,track.y+2)
     await p.mouse.down()
     await p.mouse.move(x,track.y+track.height-1,{steps:5})
     await p.mouse.up()
     assert.equal(await slider.inputValue(),await slider.getAttribute('max'),name+' slider end')
     await p.mouse.click(x,track.y+1)
     assert.equal(await slider.inputValue(),'0',name+' slider start')
    }
    const frame=await dialog.evaluate(d=>{
     const title=d.querySelector('.app-title'),header=title.parentElement
     return [d.offsetWidth,d.offsetHeight,header.offsetHeight,title.offsetLeft,getComputedStyle(title).fontSize]
    })
    const size=frame.pop()
    const compact=width<=700||height<=540
    assert.equal(size,compact?'32px':'42px')
    assert.ok(await dialog.locator('.app-title').evaluate(title=>{
     const r=title.getBoundingClientRect()
     return title.scrollWidth<=title.clientWidth+1&&[...title.parentElement.querySelectorAll('button')].every(el=>{
      const b=el.getBoundingClientRect()
      return !b.width||b.left>=r.right||b.right<=r.left
     })
    }),name+' title overlaps at '+width)
    if(!frames.has(width))frames.set(width,frame)
    assert.deepEqual(frame,frames.get(width),name+' at '+width+' '+frame+' vs '+frames.get(width))
   }
   await dialog.locator('.app-bar>button[aria-label=Back]').click()
   await dialog.waitFor({state:'hidden'})
  }
  console.log('Directory frames, titles and Back controls passed')
 }finally{await b.close()}
})()
