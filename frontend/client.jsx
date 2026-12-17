import React,{useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import axios from 'axios'
const paths={'Home':'/','Events':'/events','Register':'/register','Sign In':'/login','Participant Dashboard':'/participant','My Profile':'/profile','Organizer Dashboard':'/organizer','Manage Events':'/manage','Admin Dashboard':'/admin','Users':'/users','Judge':'/judge'}
const menus={Participant:['Participant Dashboard','My Profile'],Organizer:['Organizer Dashboard','Manage Events'],Admin:['Admin Dashboard','Users'],Judge:['Judge']}
const link=name=><a key={name} href={paths[name]}>{name}</a>
const time=t=>t.replace('T',' ')+' PKT'
const states=['Upcoming','Closed','Open'],formats=['Workshop','Competition']
const labels={date:'First Date',clock:'Festival Clock',division:'Academic Division',fee:'Entry Fee',opening:'Opening Time',closing:'Closing Time'}
function field(k,v='',options,disabled=false){
 const type=['fee','capacity'].includes(k)?'number':['opening','closing','clock'].includes(k)?'datetime-local':['date','password','email'].includes(k)?k:'text'
 const props={name:k,defaultValue:v,required:true,disabled}
 return <label key={k}>{labels[k]||k[0].toUpperCase()+k.slice(1)}
 {options?<select {...props}>{options.map(x=><option key={x}>{x}</option>)}</select>:k==='description'?<textarea {...props}/>:<input type={type} {...props} min={k==='capacity'?1:k==='fee'?0:undefined} max={k==='capacity'?26:k==='fee'?4000:undefined}/>}</label>
}
function picker(label,values,value,set){
 return <label>{label}<select value={value} onChange={e=>set(e.target.value)}>{values.map(x=><option key={x}>{x}</option>)}</select></label>
}
const search=(label,value,set)=><label>{label}<input type="search" value={value} onChange={e=>set(e.target.value)}/></label>
const matches=(s,q)=>s.toLowerCase().includes(q.trim().toLowerCase())
const detail=e=><a href={'/events/'+e.code}>{e.title} ↗</a>
function Cards({list,manage}){
 return list.length?<div className="cards">{list.map(e=><article key={e.code}>
 <header>{e.code} · {e.format}<b className={e.state}>{e.state}</b></header>
 <h3>{detail(e)}</h3><strong>PKR {e.fee.toLocaleString('en-US')}</strong>
 <p>Closing Time<br/>{time(e.closing)}</p>{manage?.(e)}</article>)}</div>:<p>No matching events.</p>
}
const compare=(a,b)=>a===b?0:a<b?-1:1
const byClose=(a,b)=>compare(a.closing,b.closing)||compare(b.code,a.code)
function Catalog({list}){
 const saved=history.state?.catalog||{}
 const [q,Q]=useState(saved.q||''),[f,F]=useState(saved.f||'All formats'),[s,S]=useState(saved.s||'All states'),[o,O]=useState(saved.o||'Default'),[p,P]=useState(saved.p||1)
 useEffect(()=>{history.replaceState({...history.state,catalog:{q,f,s,o,p}},'')},[q,f,s,o,p])
 function update(fn){return v=>{fn(v);P(1)}}
 const result=list.filter(e=>matches(e.title,q)&&(f==='All formats'||e.format===f)&&(s==='All states'||e.state===s))
 const key=o.startsWith('Fee')?'fee':'closing'
 result.sort((a,b)=>o==='Default'?states.indexOf(a.state)-states.indexOf(b.state)||byClose(a,b):compare(a[key],b[key])*(o.endsWith('↓')?-1:1)||compare(b.code,a.code))
 return <><section>{search('Title',q,update(Q))}{picker('Format',['All formats',...formats],f,update(F))}{picker('State',['All states',...states],s,update(S))}{picker('Sort',['Default','Fee ↑','Fee ↓','Closing Time ↑','Closing Time ↓'],o,update(O))}
 <button onClick={()=>{Q('');F('All formats');S('All states');O('Default');P(1)}}>Clear Filters</button></section>
 <h2>{result.length} results</h2><Cards list={result.slice(6*p-6,p*6)}/>
 {result.length>6&&<section><button disabled={p===1} onClick={()=>P(p-1)}>Previous</button>Page {p} of {Math.ceil(result.length/6)}<button disabled={6*p>=result.length} onClick={()=>P(p+1)}>Next</button></section>}</>
}
function App(){
 const [d,D]=useState(),[error,E]=useState(''),[edit,Edit]=useState(null),[q,Q]=useState(''),[role,R]=useState('All roles')
 const headers=()=>({Authorization:'Bearer '+(sessionStorage.auth||'')})
 const fail=e=>E(e.response?.data?.error||e.message)
 useEffect(()=>{axios.get('/api/data',{headers:headers()}).then(r=>D(r.data)).catch(fail)},[])
 async function act(a,b={},url){
 try{
 const {data}=await axios.post('/api/'+a,b,{headers:headers()})
 if(data.token)sessionStorage.auth=data.token
 if(a==='logout')sessionStorage.removeItem('auth')
 location.replace(url||location.pathname)
 }catch(e){fail(e)}
 }
 function submit(a,url,extra={}){
 return ev=>{
 ev.preventDefault()
 const b=Object.fromEntries(new FormData(ev.currentTarget))
 for(const k of ['fee','capacity'])if(k in b)b[k]=Number(b[k])
 act(a,{...b,...extra},url)
 }
 }
 if(!d)return <main>{error||'Loading festival…'}</main>
 const {me:u,events,users,clock,date,title,locked}=d
 const publicList=events.filter(e=>e.published),owned=events.filter(e=>e.owner===u?.id)
 const menu=u?menus[u.role]:['Register','Sign In']
 const path=location.pathname
 const page=path.startsWith('/events/')?'Event Details':Object.keys(paths).find(k=>paths[k]===path)
 const selected=events.find(e=>path==='/events/'+e.code)
 const identity=u&&<article><h2>{u.name}</h2>{u.email} · {u.role}{u.university&&<p>{u.university} · Academic Division {u.division}</p>}</article>
 const counts=list=><section>{[...states,'Draft'].map(s=><article key={s}>{s}<h2>{list.filter(e=>e.state===s).length}</h2></article>)}</section>
 const account=<>{field('name')}{field('email')}{field('password')}</>
 function content(){
 if(!['Home','Events','Event Details',...menu].includes(page))return <p>Access denied or page unavailable. {link('Home')}</p>
 switch(page){
 case 'Home':return <>
 <div className="hero"><small>UNIVERSITY PROGRAM / P04</small><h1>{title}</h1>
 <p>{date} — {new Date(Date.parse(date)+172800000).toISOString().slice(0,10)} · {publicList.length} published events</p>
 <a className="cta" href="/events">Browse Events →</a></div>
 <h2>Next registration deadlines</h2><Cards list={publicList.filter(e=>e.closing>clock).sort(byClose).slice(0,3)}/></>
 case 'Events':return <Catalog list={publicList}/>
 case 'Event Details':return selected?<article><header>{selected.code} · {selected.format}<b>{selected.state}</b></header><h2>{selected.title}</h2><p>{selected.description}</p>
 <p>Organizer · {selected.organizer}</p>Capacity · {selected.capacity} {selected.format==='Workshop'?'attendees':'teams'}<p>Entry Fee · PKR {selected.fee}</p>Opening Time · {time(selected.opening)}<p>Closing Time · {time(selected.closing)}</p></article>:<p>Event unavailable or access denied.</p>
 case 'Sign In':return <form onSubmit={submit('login','/')}>{field('email')}{field('password')}<button>Sign In</button></form>
 case 'Register':return <form onSubmit={submit('register','/participant')}>{account}{field('university')}{field('division','A',['A','B','C'])}<button>Register</button></form>
 case 'Judge':return identity
 case 'Participant Dashboard':return <>{identity}<h2>Open events</h2><Cards list={publicList.filter(e=>e.state==='Open')}/></>
 case 'My Profile':return <>{identity}<form onSubmit={submit('profile')}>{field('name',u.name)}{field('university',u.university)}<button>Save</button></form></>
 case 'Organizer Dashboard':return <>{identity}{counts(owned)}{link('Manage Events')}</>
 case 'Manage Events':{
 const fixed=edit?.published&&edit.state!=='Upcoming'
 return <>{edit?<form onSubmit={submit(edit.code?'edit':'create',null,edit.code?{code:edit.code}:{})}>
 {field('code',edit.code,null,!!edit.code)}{field('title',edit.title)}{field('description',edit.description)}
 {field('format',edit.format,formats,fixed)}
 {['capacity','fee','opening','closing'].map(k=>field(k,edit[k],null,fixed))}
 <button>Save</button><button type="button" onClick={()=>Edit(null)}>Cancel</button></form>:<>
 <section>{search('Title or Code',q,Q)}<button onClick={()=>Edit({})}>Create Event</button></section>
 <Cards list={owned.filter(e=>matches(e.code,q)||matches(e.title,q))} manage={e=><section><button onClick={()=>Edit(e)}>Edit</button><button onClick={()=>act(e.published?'unpublish':'publish',{code:e.code})}>{e.published?'Unpublish':'Publish'}</button></section>}/></>}</>
 }
 case 'Admin Dashboard':return <><h2>Accounts</h2><section>{['Admin','Organizer','Participant','Judge'].map(r=><article key={r}>{r} · {users.filter(v=>v.role===r).length}</article>)}</section>
 <h2>Events</h2>{counts(events)}
 <form onSubmit={submit('config',null,locked?{date}:{})}>{field('title',title)}{field('date',date,null,locked)}{locked&&'Dates locked after publication.'}<button>Save</button></form>
 <form onSubmit={submit('clock')}>{d.initial&&<p>Set the initial festival clock in Pakistan time. After this, you can only advance it.</p>}{field('clock',clock)}<button>Advance Clock</button></form>
 <h2>All records</h2><Cards list={events}/></>
 case 'Users':return <><form onSubmit={submit('user')}>{account}{field('role','Organizer',['Organizer','Judge'])}<button>Create User</button></form>
 <section>{search('Name or Email',q,Q)}{picker('Role',['All roles','Admin','Participant','Organizer','Judge'],role,R)}</section>
 {users.filter(v=>(role==='All roles'||role===v.role)&&(matches(v.name,q)||matches(v.email,q))).map(v=><article key={v.id}>{v.name} · {v.email} · {v.role}</article>)}</>
 }
 }
 return <><nav><strong>◈ UTF / P04</strong>{['Home','Events',...menu].map(link)}{u&&<button onClick={()=>act('logout',{},'/')}>Sign Out</button>}</nav>
 <main><header><strong>{page}</strong> Festival Clock · {time(clock)}</header>
 {error&&<aside role="alert">{error} <button onClick={()=>E('')}>Dismiss</button></aside>}
 {page!=='Home'&&<><button type="button" className="back" onClick={()=>{
  if(edit){Edit(null);E('');return}
  if(history.length>1&&document.referrer.startsWith(location.origin+'/')) history.back()
  else location.assign(page==='Event Details'?'/events':'/')
 }}>← Back</button><h1>{page}</h1></>}{content()}</main></>
}
createRoot(document.querySelector('#root')).render(<App/>)

