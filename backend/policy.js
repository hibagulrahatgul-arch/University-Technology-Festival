function check(ok,message){
 if(!ok) throw Object.assign(new Error(message),{status:400})
}
function valid(t){
 return typeof t==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(t) && Number.isFinite(Date.parse(t+'Z')) && new Date(t+'Z').toISOString().slice(0,16)===t
}
const state=(e,t)=>!e.published?'Draft':t<e.opening?'Upcoming':t<e.closing?'Open':'Closed'
function str(x){
 check(typeof x==='string' && x.trim(),'Complete all required fields.')
 return x.trim()
}
function validate(d){
 check(valid(d.date+'T00:00') && valid(d.clock),'Invalid festival date or clock.')
 const windows=new Map()
 for(const e of d.events){
  check(/^[A-Z0-9]+$/.test(e.code),'Use uppercase letters and digits for Code.')
  check(['Workshop','Competition'].includes(e.format),'Invalid format.')
  check(Number.isInteger(e.capacity)&&e.capacity>=1&&e.capacity<=26,'Capacity must be 1–26 whole entries.')
  check(Number.isInteger(e.fee)&&e.fee>=0&&e.fee<=4000,'Entry fee must be 0–4000 whole rupees.')
  check(valid(e.opening)&&valid(e.closing)&&e.opening<e.closing&&e.closing<d.date+'T00:00',e.code+' requires opening before closing and closing before festival midnight.')
  if(e.published&&e.format==='Competition'){
   if(!windows.has(e.owner)) windows.set(e.owner,[])
   windows.get(e.owner).push([e.opening,1],[e.closing,-1])
  }
 }
 for(const list of windows.values()){
  let n=0
  for(const [,delta] of list.sort(([a,x],[b,y])=>a===b?x-y:a<b?-1:1))
   check((n+=delta)<=2,'This organizer would have three competitions open simultaneously.')
 }
}
function change(d,u,a,b){
 const old=d.events.find(e=>e.code===b.code)
 if(a==='create'){
  check(!old,'Code already exists.')
  check(typeof b.code==='string'&&b.code,'Code required.')
 }else{
  check(old && old.owner===u.id,'Event unavailable or access denied.')
 }
 const e=old||{code:b.code,owner:u.id,published:false}
 const started=d.clock>=e.opening
 if(a==='publish'||a==='unpublish'){
  check(!started,'Publication can change only before opening.')
  e.published=a==='publish'
  if(e.published)d.locked=true
 }else{
  e.title=str(b.title)
  e.description=str(b.description)
  for(const k of ['format','capacity','fee','opening','closing']){
   if(e.published&&started)check(b[k]===undefined||b[k]===e[k],'Only title and description can change after opening.')
   else e[k]=b[k]
  }
  if(!old)d.events.push(e)
 }
 validate(d)
}
module.exports={check,str,state,validate,change}
