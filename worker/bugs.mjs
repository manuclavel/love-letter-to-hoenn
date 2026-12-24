// Cloudflare Pages advanced-mode Worker. Only /api/bugs* is routed here.
const path='/api/bugs'
const repo='manuclavel/love-letter-to-hoenn'
const categories=['Map & terrain','Pokémon & NPCs','Music & sound','Pokédex','Other menus','Performance','Other']
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
const fail=(error,status=400)=>reply({error},status)
const ready=env=>Boolean(env.GITHUB_TOKEN&&env.BUG_IMAGES&&env.TURNSTILE_SECRET&&env.TURNSTILE_SITE_KEY)
async function read(request){
 const reader=request.body?.getReader()
 if(!reader)throw Error()
 const decoder=new TextDecoder()
 let text='',size=0
 while(true){
  const {done,value}=await reader.read()
  if(done)break
  size+=value.length
  if(size>1500000){await reader.cancel();throw Error()}
  text+=decoder.decode(value,{stream:true})
 }
 return JSON.parse(text+decoder.decode())
}
export default {
 async fetch(request,env){
  const url=new URL(request.url)
  if(!url.pathname.startsWith(path))return env.ASSETS.fetch(request)
  try{
   if(request.method==='GET'){
    if(url.pathname===path)return reply({siteKey:ready(env)?env.TURNSTILE_SITE_KEY:null,categories})
    const key=url.pathname.slice(path.length+1)
    if(!/^\/api\/bugs\/[a-f0-9-]{36}\.jpg$/.test(url.pathname)||!env.BUG_IMAGES)return fail('Not found',404)
    const image=await env.BUG_IMAGES.get(key,'arrayBuffer')
    if(!image)return fail('Not found',404)
    return new Response(image,{headers:{'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Cache-Control':'public, max-age=3600'}})
   }
   if(request.method!=='POST'||url.pathname!==path)return fail('Method not allowed',405)
   if(!ready(env))return fail('Reporting is not configured.',503)
   if(request.headers.get('origin')!==url.origin||url.hostname!=='lovelettertohoenn.pages.dev')return fail('Invalid origin.',403)
   if(request.headers.get('content-type')!=='application/json')return fail('Expected JSON.',415)
   let body
   try{body=await read(request)}catch{return fail('Invalid or oversized report.')}
   const {category,description,location,photo,token,publicReport}=body||{}
   if(publicReport!==true||!categories.includes(category)||typeof description!=='string'||description.trim().length<5||description.length>2000||
    typeof location!=='string'||location.length>180||/[\r\n]/.test(location)||typeof token!=='string'||!token||token.length>2048)return fail('Check the report fields and public notice.')
   let bytes
   if(photo){
    if(typeof photo!=='string'||photo.length>1400000||!photo.startsWith('/9j/'))return fail('Invalid screenshot.')
    try{bytes=Uint8Array.from(atob(photo),ch=>ch.charCodeAt(0))}catch{return fail('Invalid screenshot.')}
    if(bytes.length<100||bytes.at(-2)!==255||bytes.at(-1)!==217)return fail('Invalid screenshot.')
   }
   const verification=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
    method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:token})
   })
   const check=await verification.json()
   if(!check.success||check.hostname!==url.hostname||check.action!=='report_bug')return fail('Verification expired. Please try again.',403)
   // Keep submitted text out of Markdown links, mentions and issue references.
   const plain=s=>s.replace(/\r\n?/g,'\n').replace(/[\x00-\x09\x0b-\x1f\x7f]/g,' ').replace(/@/g,'＠').trim()
   const text=plain(description)
   if(text.length<5)return fail('Please describe the problem.')
   const block=s=>s.split('\n').map(line=>'    '+line).join('\n')
   let content='**Category** '+category+'\n\n'+block(text)
   if(location)content+='\n\n**Map pin**\n\n'+block(plain(location))
   let key
   if(bytes){
    key=crypto.randomUUID()+'.jpg'
    await env.BUG_IMAGES.put(key,bytes)
    content+='\n\n![Public screenshot]('+url.origin+path+'/'+key+')'
   }
   const result=await fetch('https://api.github.com/repos/'+repo+'/issues',{
    method:'POST',headers:{Authorization:'Bearer '+env.GITHUB_TOKEN,'User-Agent':'lovelettertohoenn-reports',Accept:'application/vnd.github+json','Content-Type':'application/json'},
    body:JSON.stringify({title:'['+category+'] '+text.split('\n')[0].slice(0,90),body:content,labels:['bug']})
   })
   if(result.status!==201){
    if(key)await env.BUG_IMAGES.delete(key)
    return fail('GitHub could not accept this report. Your draft is still here.',502)
   }
   return reply({number:(await result.json()).number},201)
  }catch{return fail('Could not confirm submission. Check GitHub Issues before retrying.',502)}
 }
}
