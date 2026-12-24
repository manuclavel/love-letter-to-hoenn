// Existing map and Pokédex data join a location and its subarea with a middle dot.
export const placeLabel=name=>name.replaceAll(' \u00b7 ', ', ')

// Keep native selects for forms, keyboard search and assistive technology.
// Pointer users get the same scrollable menu and arrow as the track list.
function updateMeter(input){
 const value=100*(+input.value-Number(input.min||0))/(Number(input.max||100)-Number(input.min||0))
 const level=(Number.isFinite(value)?value:0).toFixed(2)+'%'
 if(input.style.getPropertyValue('--level')!==level)input.style.setProperty('--level',level)
}
window.updateMeter=updateMeter
for(const input of document.querySelectorAll('input[type=range]')){
 updateMeter(input)
 input.addEventListener('input',()=>updateMeter(input))
}
let dropdown
function close(){
 if(!dropdown)return
 dropdown.owner.removeAttribute('aria-controls')
 dropdown.owner.removeAttribute('aria-expanded')
 dropdown.owner.removeAttribute('aria-activedescendant')
 dropdown.menu.remove()
 dropdown=null
}
function open(owner){
 if(dropdown?.owner===owner){close();return}
 close()
 owner.focus({preventScroll:true})
 const menu=document.createElement('div')
 menu.id='emerald-picker'
 menu.className='panel picker'
 menu.setAttribute('role','listbox')
 menu.setAttribute('aria-label',owner.getAttribute('aria-label'))
 owner.setAttribute('aria-controls',menu.id)
 owner.setAttribute('aria-expanded','true')
 const rows=[]
 let group,index
 function highlight(i,scroll){
  rows[index]?.classList.remove('cursor')
  index=i
  rows[i].classList.add('cursor')
  owner.setAttribute('aria-activedescendant',rows[i].id)
  if(scroll)menu.scrollTop=rows[i].offsetTop-(menu.clientHeight-rows[i].offsetHeight)/2
 }
 function select(i){
  if(owner.options[i].disabled)return
  close()
  owner.selectedIndex=i
  owner.dispatchEvent(new Event('input',{bubbles:true}))
  owner.dispatchEvent(new Event('change',{bubbles:true}))
 }
 for(const option of owner.options){
  const parent=option.parentElement
  if(parent!==owner&&parent!==group){
   const heading=document.createElement('strong')
   heading.textContent=parent.label
   menu.append(heading)
   group=parent
  }
  const i=option.index,row=document.createElement('div')
  row.id='choice-'+i
  row.setAttribute('role','option')
  row.setAttribute('aria-selected',option.selected)
  row.textContent=option.label
  row.onpointermove=e=>{if(e.pointerType==='mouse')highlight(i,false)}
  row.onclick=()=>select(i)
  rows.push(row)
  menu.append(row)
 }
 document.body.append(menu)
 const rect=owner.getBoundingClientRect()
 const above=rect.top>innerHeight-rect.bottom
 menu.style.minWidth=Math.min(innerWidth-16,Math.max(210,rect.width))+'px'
 menu.style.maxHeight=Math.min(innerHeight*.65,510,(above?rect.top:innerHeight-rect.bottom)-14)+'px'
 menu.style[above?'bottom':'top']=(above?innerHeight-rect.top:rect.bottom)+4+'px'
 menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-menu.offsetWidth-8))+'px'
 highlight(Math.max(owner.selectedIndex,0),true)
 dropdown={owner,menu,move:step=>highlight(Math.max(0,Math.min(index+step,rows.length-1)),true),choose:()=>select(index)}
}
document.addEventListener('pointerdown',e=>{
 const target=e.target
 if(target instanceof HTMLSelectElement&&!target.closest('dialog')&&target.options.length&&!target.disabled&&e.button===0){
  e.preventDefault()
  open(target)
 }else if(!dropdown?.menu.contains(target))close()
},true)
document.addEventListener('keydown',e=>{
 const target=e.target
 if(!dropdown){
  if(target instanceof HTMLSelectElement&&!target.closest('dialog')&&target.options.length&&['Enter',' '].includes(e.key)){
   e.preventDefault();e.stopPropagation();open(target)
  }
  return
 }
 if(e.key==='Tab'){close();return}
 const {owner,move,choose}=dropdown
 e.stopPropagation()
 if(e.key==='Escape')close()
 else if(['Enter',' '].includes(e.key))choose()
 else if(e.key==='ArrowDown'||e.key==='ArrowUp')move(e.key==='ArrowDown'?1:-1)
 else if(e.key==='Home'||e.key==='End')move(e.key==='Home'?-owner.length:owner.length)
 else{close();return}
 e.preventDefault()
},true)
window.addEventListener('resize',close)
window.addEventListener('scroll',close)
window.addEventListener('blur',close)

