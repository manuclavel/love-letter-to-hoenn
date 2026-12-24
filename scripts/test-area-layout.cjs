// Run against the local atlas. Exercise the real list with all encounters visible.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage({reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto((process.env.MAP_ORIGIN||'http://127.0.0.1:8767')+'/#pokedex/001/area')
  await p.waitForSelector('#dex-places')
  for(const [width,height] of [[1366,800],[390,844],[320,568],[844,390],[568,320],[768,1024],[701,800]]){
   await p.setViewportSize({width,height})
   const result=await p.evaluate(async()=>{
    await document.fonts.ready
    const q=s=>document.querySelector(s),box=e=>e.getBoundingClientRect()
    const places=q('#dex-places'),issues={},counts={entries:0,states:0}
    const data=(await fetch('/pokedex/entries.json').then(r=>r.json())).entries
    const check=mon=>{
     counts.states++
     const fail=msg=>(issues[msg]??=new Set()).add(mon.name)
     const first=places.querySelector('tbody tr:nth-child(2)')
     if(first){
      const cells=[...first.cells]
      if(cells.some(el=>getComputedStyle(el).verticalAlign!=='top'))fail('misaligned labels')
      if(box(first).top+40>box(places).bottom)fail('first encounter obscured')
     }
     const related=places.querySelector('.dex-way:first-child .dex-related')
     if(related&&box(related).bottom>box(places).bottom)fail('related link obscured')
     const bounds=box(places),map=box(q('#dex-map'))
     if(q('#dex-name').textContent!==mon.name.toUpperCase()||!places.textContent.trim())fail('missing entry')
     if(!bounds.height||!map.height||map.bottom>bounds.top||bounds.bottom>innerHeight)fail('map or panel bounds')
     const rows=mon.areas.filter(r=>!['Evolution','Breeding','Link trade','Distribution','In-game trade','Gift','Starter','Fossil','Revival','Gift Egg'].includes(r.method))
     if(places.querySelector('[href="#DayCare"]')||q('#dex-spots [href="#DayCare"]'))fail('breeding location')
     if([...places.querySelectorAll('.dex-method')].some(e=>/trade|gift|starter|fossil|revival/i.test(e.textContent)))fail('non-catch method')
     if(q('#dex-special'))fail('unexpected toggle')
     for(const row of rows.filter(r=>r.special&&r.target)){
      if(![...document.querySelectorAll('#dex-spots a')].some(a=>a.hash.endsWith(row.target)))fail('missing special map link')
     }
     if(places.querySelectorAll('.dex-way .dex-method').length!==rows.filter(r=>!r.chance).length)fail('unexpected acquisition method')
     if(!rows.length&&(places.textContent!=='Area Unknown'||q('#dex-spots').childElementCount||!q('#dex-unknown').hidden))fail('missing empty state')
     if(places.querySelectorAll('td:nth-child(3)').length!==rows.filter(r=>r.chance).length)fail('missing encounter')
     if(places.scrollWidth>places.clientWidth+1)fail('horizontal scroll')
     for(const el of places.querySelectorAll('.dex-place,.dex-method,.dex-note,.dex-related,tbody td,tbody th,.dex-way')){
      const r=box(el)
      if(r.left<bounds.left-1||r.right>bounds.right+1||el.scrollWidth>el.clientWidth+1)fail('overflow '+el.className)
      if(r.bottom-bounds.top>places.scrollHeight+7)fail('unreachable')
      if(el.matches('th[scope=row]')&&Math.abs(r.height-box(el.nextElementSibling).height)>1)fail('row height')
      if(el.matches('td:nth-child(3)')&&!el.style.getPropertyValue('--chance'))fail('missing meter')
     }
    }
    for(const [i,btn] of [...document.querySelectorAll('.dex-row')].entries()){
     btn.click()
     counts.entries++
     check(data[i])
    }
    return {counts,issues:Object.entries(issues).map(([k,s])=>[k,s.size,[...s].slice(0,3)])}
   })
   console.log(width,JSON.stringify(result))
   assert.equal(result.counts.entries,386)
   if(result.issues.length)errors.push(width)
  }
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})()
