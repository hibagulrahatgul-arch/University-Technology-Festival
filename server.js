require('dotenv').config({quiet:true})
const express=require('express'),crypto=require('node:crypto')
const {MongoClient}=require('mongodb')
const {check,str,state,validate,change}=require('./policy')
const app=express()
const id=()=>crypto.randomBytes(24).toString('hex')
const hash=(pw,salt)=>crypto.scryptSync(pw,salt,64).toString('hex')
function account(d,b,role){
 const email=str(b.email).toLowerCase()
 check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Invalid email.')
 check(!d.users.some(u=>u.email===email),'Email already registered.')
 str(b.password)
 const u={id:id(),name:str(b.name),email,role}
 u.hash=hash(b.password,u.id)
 if(role==='Participant'){
  check(['A','B','C'].includes(b.division),'Invalid academic division.')
  Object.assign(u,{division:b.division,university:str(b.university)})
 }
 d.users.push(u)
 return u
}
function seed(){
 const d={_id:'P04',version:0,title:'University Technology Festival',date:'2027-01-15',clock:'2027-01-05T12:00',locked:false,events:[],users:[],sessions:[]}
 const [admin,x,y]=['admin','studio','labs'].map((key,i)=>account(d,{name:['Festival Admin','Ayesha Khan','Ali Shah'][i],email:key+'@p04.example',password:process.env[key.toUpperCase()+'_PASSWORD']},i?'Organizer':'Admin'))
 if(process.env.FRESH==='1')return {...d,initial:true}
 const titles=['Robot Rally','Design Systems','Code Sprint','Cloud Studio','Data Quest','Creative Coding','Circuit Race','Web Accessibility']
 titles.forEach((title,i)=>{
  const time=n=>'2027-01-'+String(n).padStart(2,'0')+'T10:00'
  change(d,i%4<2?x:y,'create',{code:'UT0'+(i+1),title,description:['Build and race an autonomous rover.','Create a reusable interface library.','Solve timed algorithm challenges.','Deploy a small cloud service.','Find patterns in a campus dataset.','Draw generative art with JavaScript.','Assemble a working sensor circuit.','Test a web page with keyboard navigation.'][i],format:i%2?'Workshop':'Competition',capacity:12+i,fee:i*400,opening:time([1,2,3,4,6,7,8,9][i]),closing:time([4,5,8,9,11,12,13,14][i])})
  d.events[i].published=true
 })
 d.locked=true
 validate(d)
 return d
}
const safe=({hash,...rest})=>rest
app.use(express.json({limit:'32kb'}))
app.use('/api',async(req,res)=>{
 res.set('Cache-Control','no-store')
 if(!db)await connect(process.env.MONGODB_URI)
 const d=await db.findOne({_id:'P04'})
 const token=req.get('Authorization')?.slice(7)
 const session=d.sessions.find(s=>s.token===token&&s.until>Date.now())
 let u=d.users.find(v=>v.id===session?.uid)
 const role=r=>check(u?.role===r,'Access denied.')
 const b=req.body||{},a=req.path.slice(1)
 if(req.method==='POST'){
  d.sessions=d.sessions.filter(s=>s.until>Date.now())
  if(a==='login'||a==='register'){
   if(a==='register')u=account(d,b,'Participant')
   else{
    u=d.users.find(v=>v.email===str(b.email).toLowerCase())
    str(b.password)
    check(u&&hash(b.password,u.id)===u.hash,'Incorrect email or password.')
   }
   const t=id()
   d.sessions.push({token:t,uid:u.id,until:Date.now()+86400000})
   res.locals.token=t
  }else if(a==='logout')d.sessions=d.sessions.filter(s=>s.token!==token)
  else if(a==='profile'){
   role('Participant')
   u.name=str(b.name)
   u.university=str(b.university)
  }else if(a==='user'){
   role('Admin')
   check(['Organizer','Judge'].includes(b.role),'Invalid role.')
   account(d,b,b.role)
  }else if(a==='config'||a==='clock'){
   role('Admin')
   if(a==='clock'){
    check(d.initial||b.clock>d.clock,'Select a later festival time.')
    d.initial=false
    d.clock=b.clock
   }else{
    check(!d.locked||d.date===b.date,'Festival dates locked after first publication.')
    d.title=str(b.title)
    d.date=b.date
   }
   validate(d)
  }else{
   role('Organizer')
   check(!d.initial,'Administrator must set the initial clock first.')
   check(['create','edit','publish','unpublish'].includes(a),'Unknown action.')
   change(d,u,a,b)
  }
  const version=d.version++
  check((await db.replaceOne({_id:'P04',version},d)).matchedCount,'Data changed. Refresh and retry.')
  return res.json({token:res.locals.token})
 }
 check(a==='data','Unknown endpoint.')
 const {title,date,clock,locked}=d
 res.json({title,date,clock,locked,initial:d.initial,me:u&&safe(u),users:u?.role==='Admin'?d.users.map(safe):undefined,
 events:d.events.filter(e=>e.published||u?.role==='Admin'||e.owner===u?.id).map(e=>({...e,state:state(e,clock),organizer:d.users.find(v=>v.id===e.owner).name}))})
})
app.use(express.static('public'))
app.get('/{*path}',(req,res)=>res.sendFile(__dirname+'/public/index.html'))
app.use((err,req,res,next)=>res.status(err.status||500).json({error:err.status?err.message:'Storage error. Try again.'}))
let db, pending
function connect(uri){
 if(!pending)pending=openDatabase(uri).catch(error=>{pending=null;throw error})
 return pending
}
async function openDatabase(uri){
 const client=await MongoClient.connect(uri)
 const collection=client.db('tech_festival_p04').collection('users')
 if(!await collection.findOne({_id:'P04'},{projection:{_id:1}}))
  await collection.updateOne({_id:'P04'},{$setOnInsert:seed()},{upsert:true})
 db=collection
}
async function start(uri,port){
 await connect(uri)
 return app.listen(port)
}
if(require.main===module&&!process.env.VERCEL)start(process.env.MONGODB_URI,process.env.PORT||3000)
module.exports=app
module.exports.start=start
module.exports.seed=seed
module.exports.listenWithStore=function(store,port=0){db=store;return app.listen(port,'127.0.0.1')}


