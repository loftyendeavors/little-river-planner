import React, {useState as state,useRef,useEffect,useLayoutEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowLeft,ArrowRight,ChevronDown,ChevronLeft,ChevronRight,Check,CalendarDays,MessageCircle,Plus,Minus,X,Copy,Search,Leaf,Pencil,Inbox,Mail,Undo2,Trash2,Heart} from 'lucide-react'
import Snap from '../../js/chefsnap.js'
import type {Crop,Inquiry,Change,Receipt} from './schema'
import {loadSetup,saveSetup} from './store'
import type {Usual} from './store'

function DateField({label,value,min,max,change}){
 return <label className="weekSelect">{label}<span><select aria-label={label} value={value} onChange={e=>change(+e.target.value)}>{weeks.slice(min,max+1).map(i=><option key={i} value={i}>{md(i)}</option>)}</select>{icon(ChevronDown,{size:15})}</span></label>
}
function WeeklyRequest({modal,save}){
 const {c,w,pref,edit,intent}=modal
 const [from,start]=state(edit?.from??w)
 const [to,end]=state(edit?.to??modal.end??Math.min(w+3,c.last))
 const base=weeks.slice(from,to+1).map(i=>edit&&edit.from<=i&&i<=edit.to?edit.amount:c.w[i])
 const baseLo=Math.min(...base),baseHi=Math.max(...base)
 const baseText=baseHi===baseLo?amount(c,baseLo):baseLo+'–'+amount(c,baseHi)
 // Steps a chef can feel: half a pound under 10 lb, whole units above; a typed figure may still carry one decimal.
 const tick=c.u==='lb'&&baseHi<10?.5:1
 const [value,write]=state(String(intent==='more'?Math.round((baseHi+tick)/tick)*tick:intent==='less'?Math.max(c.u==='lb'?.5:1,Math.round(((baseLo||baseHi)-tick)/tick)*tick):(edit?.amount??baseLo)))
 const [note,setNote]=state(edit?.note??(pref?'Prefer '+pref+' if available.':''))
 const service=edit?.service??modal.service
 const activeService=service!=null&&Math.floor(service/7)>=from&&Math.floor(service/7)<=to?service:null
 const n=Number(value.trim().replace(',','.')),weighted=c.u==='lb'
 const numeric=Number.isFinite(n)&&n>0&&n<=9999&& (weighted?/^\d*([.,]\d)?$/:/^\d+$/).test(value.trim())
 const directionOK=intent==='more'?n>baseLo:intent==='less'?n<baseHi:true
 const ok=numeric&&directionOK
 const range=weeks.slice(from,to+1),count=range.length
 const gaps=range.filter(i=>n>c.w[i]),no=range.filter(i=>!c.w[i])
const conflict=modal.others?.find(r=>!derived(r)&&r.id!==edit?.id&&r.crop===c.id&&!r.reply&&r.from<=to&&r.to>=from)
 const largest=gaps.sort((a,b)=>c.w[a]-c.w[b])[0],delta=Math.round((n-c.w[largest])*10)/10
 const step=weighted&&(c.peak<10||n<=1)?.5:1
 const low=minimum(c,from,to)
 function adjust(d){write(String(Math.round(Math.min(9999,Math.max(weighted?.1:1,(ok?n:0)+step*d))*10)/10))}
 return <form onSubmit={e=>{e.preventDefault();if(ok&&!conflict)save({id:edit?.id,kind:'weekly',service:activeService,crop:c.id,name:c.n,amount:n,from,to,note:note.trim()})}}>
 <div className="askIdentity"><Thumb c={c}/><div><b>{c.n} · {price(c)}</b><span>{edit?'Previous request':'Planned'}: {baseText}/week</span></div></div>
 {service!=null&&<div className="serviceInfo">{activeService!=null?'Service: '+serviceLabel(service)+'. Please confirm this date.':'Your range no longer includes '+serviceLabel(service)+'. That service date will be left out.'}</div>}
 <div className="pair ctl"><b>Weekly total</b><div className="step"><button type="button" onClick={()=>adjust(-1)} aria-label="Decrease">{icon(Minus)}</button><input aria-label="Weekly amount" inputMode={weighted?'decimal':'numeric'} maxLength={6} onFocus={e=>e.target.select()} value={value} onChange={e=>write(e.target.value)}/><span>{unit(c,n)}</span><button type="button" onClick={()=>adjust(1)} aria-label="Increase">{icon(Plus)}</button></div></div>
 <p className="fine amountHelp">Enter your new weekly total, not the difference.</p>
 {!numeric&&<p role="alert" className="warn">{weighted?'Enter a positive weight up to 9,999 with at most one decimal.':'Enter a whole number from 1 to 9,999.'}</p>}
 {numeric&&!directionOK&&<p role="alert" className="warn">Choose {intent==='more'?'more than '+amount(c,baseLo):'less than '+amount(c,baseHi)} per week.</p>}
 <div className="dates"><DateField label="First Monday" min={c.first} max={c.last} value={from} change={i=>{start(i);if(i>to)end(i)}}/><DateField label="Last Monday" min={from} max={c.last} value={to} change={end}/></div>
 {ok&&<div className={'planCheck'+(gaps.length?' caution':'')} aria-live="polite">
 <div className="pair"><b>{amount(c,n)} per week</b><strong>Est. {dollars(n*c.p)}/week</strong></div>
 <div className="checkCopy">{gaps.length?<>{count===1?'Above plan for this week.':gaps.length+' of '+count+' weeks above plan.'} <b>Largest shortfall: {amount(c,delta)} on {md(largest)}.</b>{no.length>0?' No harvest planned '+no.map(md).join(', ')+'.':''}</>:<b>Within plan for {count===1?'this week':'all '+count+' weeks'}.</b>}</div>
 {n>baseLo&&n<baseHi&&<p className="fine">This sets the same total for every selected week. Some weeks will go up and others down.</p>}
 {gaps.length>0&&low>0&&intent!=='more'&&<button type="button" className="adjust" onClick={()=>write(String(low))}>Use {amount(c,low)} per week instead {icon(ArrowRight,{size:16})}</button>}
 {count>1&&<details className="checks"><summary>Check each week {icon(ChevronDown)}</summary><div><b>Monday</b><b>Planned</b><b>Extra needed</b></div>{range.map(i=><div key={i}><span>{md(i)}</span><span>{amount(c,c.w[i])}</span><b>{n>c.w[i]?amount(c,Math.round((n-c.w[i])*10)/10):'None'}</b></div>)}</details>}
 </div>}
 <label className="field">Note to {G} (optional)<textarea maxLength={320} rows={2} placeholder="Variety, size, a special dinner…" value={note} onChange={e=>setNote(e.target.value)}/></label>
 {conflict&&<p className="warn" role="status">This overlaps your {span(conflict.from,conflict.to)} request. Change the dates or edit the saved request in Requests.</p>}
 <CTA type="submit" disabled={!ok||!!conflict}>Review request {icon(ArrowRight)}</CTA>
 </form>
}
function Idea({modal,save}){
 const tray=modal.type==='tray'
 const [note,change]=state(modal.edit?.note??modal.initial??(modal.service!=null?'For service on '+serviceLabel(modal.service)+': ':''))
 return <form onSubmit={e=>{e.preventDefault();if(note.trim())save({id:modal.edit?.id,name:tray?'Microgreens':'Crop suggestion',kind:modal.type,note:note.trim()})}}>
 <label className="field">{tray?'Which greens, how many trays and when?':'What would you like '+G+' to grow?'}<textarea rows={4} maxLength={320} placeholder={tray?'A tray of spicy greens for Friday service…':'A crop or variety, how much and when…'} value={note} onChange={e=>change(e.target.value)}/></label>
 <CTA type="submit" disabled={!note.trim()}>Review request {icon(ArrowRight)}</CTA>
 </form>
}
function TextDraft({t,service}){
 const [msg,write]=state('Hi '+(SNAP.farm.grower||'there')+', it’s '+R+'. '+(service!=null?'Could you confirm what’s available for service on '+serviceLabel(service)+'? ':'For the week of '+md(t)+', '))
 const [result,status]=state('')
 const field=useRef(null)
 async function copy(){
  try{await navigator.clipboard.writeText(msg);status('Copied. Paste it into your message to '+G+'.')}
  catch{field.current.focus();field.current.select();let success=false;try{success=document.execCommand('copy')}catch{}status(success?'Copied. Paste it into your message to '+G+'.':'Text selected. Use Copy, then paste it in Messages.')}
 }
 return <><p>Orders go directly to {G} by text. This preview has no phone number connected.</p>
 <label className="field">Your message<textarea ref={field} rows={5} value={msg} onChange={e=>{write(e.target.value);status('')}}/></label>
 <CTA disabled={!msg.trim()} onClick={copy}>{icon(Copy)} Copy message</CTA><p role="status">{result}</p></>
}

// A preview compares the current draft to the last approved snapshot.
// One immutable change set drives the review, the inbox notice and the email.
function changed(before:Inquiry[],after:Inquiry[]):Change[]{
 const keys=['kind','crop','amount','from','to','note','service','varieties','only','months']
 const same=(x,y)=>JSON.stringify(x??null)===JSON.stringify(y??null)
 const rows=after.filter(r=>!r.reply).map(r=>({before:before.find(x=>x.id===r.id),after:r})).filter(({before:b,after:a})=>!b||keys.some(k=>!same(a[k],b[k])))
 return [...rows,...before.filter(r=>!r.reply&&!after.some(x=>x.id===r.id)).map(r=>({before:r}))]
}
const declined=r=>!!r?.crop&&r.amount===0
const favLine=r=>r?.varieties?.length?'♥ '+r.varieties.join(', ')+(r.only?' only':''):''
const monthsLine=r=>r?.months?.length?r.months.map(k=>monthNames[months.find(m=>ym(m)===k)]?.slice(0,3)).filter(Boolean).join(', '):'All season'
const requestLine=r=>r?.kind==='confirm'?'At the farm’s estimate · '+monthsLine(r):r?.kind==='tray'&&r.amount?r.amount+' '+(r.amount===1?'tray':'trays')+'/week · '+span(r.from,r.to):declined(r)?'Not interested · '+(r.to===r.from?'Week of '+md(r.from):span(r.from,r.to)):r.crop?amount(crop(r.crop),r.amount)+(r.to===r.from?' · Week of '+md(r.from):'/week · '+span(r.from,r.to)):''
const serviceLine=r=>r?.service!=null?'Service '+serviceLabel(r.service):''
const short=(s,n=78)=>{const t=s.replace(/\s+/g,' ').trim();return t.length<=n?t:t.slice(0,n-1).trimEnd()+'…'}
const editRequest=(r,show)=>derived(r)?show({type:'usual',id:r.crop||r.mix,returnTo:'requests'}):show({type:r.kind,c:crop(r.crop),edit:r,returnTo:'requests'})
function highlightChange({before:b,after:a}:Change){
 if(!a)return declined(b)?'Restore interest':'Withdraw'
 if(derived(a))return a.kind==='confirm'?(b?'Changed':'At the farm’s estimate'):a.kind==='tray'?'Trays a week':(b?'Your usual week, changed':'Your usual week')
 if(declined(a))return 'No demand'
 if(a.crop){
  const old=weeks.slice(a.from,a.to+1).map(i=>b&&b.from<=i&&i<=b.to?b.amount:crop(a.crop).w[i])
  if(a.amount>Math.min(...old)&&a.amount>=Math.max(...old))return 'More'
  if(a.amount<Math.max(...old)&&a.amount<=Math.min(...old))return 'Less'
  if(a.amount<Math.max(...old)&&a.amount>Math.min(...old))return 'New weekly total'
 }
 if(!b)return 'New'
 if(b.amount!==a.amount||b.from!==a.from||b.to!==a.to)return 'Change'
 if(b.service!==a.service)return 'Service changed'
 return 'Note changed'
}
function farmLine({before:b,after:a}:Change){
 const r=a||b
 const fav=favLine(r)?' · '+favLine(r):''
 if(a&&a.kind==='confirm')return a.name+': confirms the farm’s estimate · '+monthsLine(a)+fav
 if(a&&a.kind==='weekly'&&derived(a))return a.name+': usual week '+amount(crop(a.crop),estimate(crop(a.crop)))+' → '+amount(crop(a.crop),a.amount)+'/wk · '+span(a.from,a.to)+fav+(aboveWeeks(crop(a.crop),a).length?' · Above plan '+aboveWeeks(crop(a.crop),a).length+' wk':'')
 if(a&&a.kind==='tray'&&a.amount)return a.name+': '+requestLine(a)
 if(!a)return declined(r)?r.name+': Interest restored · '+span(r.from,r.to):'Withdraw '+r.name+': '+(requestLine(r)||short(r.note))
 if(declined(a))return a.name+': '+requestLine(a)
 let line=r.name+': '
 if(b&&a.crop&&b.amount!==a.amount&&b.from===a.from&&b.to===a.to)line+=amount(crop(a.crop),b.amount)+' → '
 else if(b&&a.crop&&(b.to!==a.to||b.from!==a.from))line+=requestLine(b)+' → '
 else if(b)line+='Updated · '
line+=requestLine(a)+fav
 if(a.service!=null)line+=' · '+serviceLine(a)
 else if(b?.service!=null)line+=' · Service date removed'
 if(a.note)line+=(a.crop?' · ':'')+short(a.note,68)
 else if(b?.note)line+=' · Note removed'
 return line
}
function receiptOf(changes:Change[]):Receipt{
 const total=changes.length,only=changes[0]
 const same=changes.every(({after:a})=>a?.crop&&!derived(a)&&a.from===only.after?.from&&a.to===only.after?.to&&(a.service??null)===(only.after?.service??null))
 const day=same&&only.after.service!=null&&only.after.from===only.after.to
 const when=same?(day?serviceLabel(only.after.service):only.after.from===only.after.to?'Week of '+md(only.after.from):span(only.after.from,only.after.to)):''
 const usualOnly=changes.every(x=>derived(x.after||x.before))
 const label=usualOnly&&total>1?'Usual weeks · '+total+' crops':total===1?(only.after?only.after.name+(declined(only.after)?' · No demand':only.before?' updated':' request'):only.before.name+(declined(only.before)?' · Interest restored':' withdrawn')):total+(changes.every(x=>!x.before)?' requests':' changes')
 const subject=[R,when,label].filter(Boolean).join(' · ')
 const lines=changes.map(delta=>{
  const a=delta.after,b=delta.before
  if(declined(a))return same?a.name+': Not interested for these weeks':farmLine(delta)
  if(derived(a||b))return farmLine(delta)
  if(!same||!a?.crop||b&&(a.from!==b.from||a.to!==b.to||a.service!==b.service))return farmLine(delta)+(a?.crop&&a.amount>minimum(crop(a.crop),a.from,a.to)?' · Above plan':'')
  const c=crop(a.crop)
  const need=a.amount>minimum(c,a.from,a.to)
  const text=a.name+': '+(b&&a.amount!==b.amount?amount(c,b.amount)+' → ':'')+amount(c,a.amount)+(a.from!==a.to?'/wk':'')
  const note=a.note?short(a.note,55):b?.note?'Note removed':''
  return [text,!day&&serviceLine(a),note,need?'Above plan':''].filter(Boolean).join(' · ')
 })
 // New confirmations of the farm's estimate read as one line: they change no figure.
 const fresh=changes.filter(x=>x.after?.kind==='confirm'&&!x.before)
 const kept=lines.filter((_,i)=>!fresh.includes(changes[i]))
 if(fresh.length>1)kept.push(fresh.length+' crops at the farm’s estimate: '+fresh.map(x=>x.after.name+(favLine(x.after)?' ('+favLine(x.after)+')':'')).join(', '))
 return {id:Date.now(),subject,changes,lines:fresh.length>1?kept:lines}
}
function RequestCard({delta,show,revert,history=false}:any){
 const {before:b,after:a}=delta,r=a||b
 const prior=b&&a&&requestLine(b)!==requestLine(a)
 const cost=a?.crop&&a.kind==='weekly'&&!declined(a)?dollars(a.amount*crop(a.crop).p):''
 const extra=a?.crop&&a.kind==='weekly'?(derived(a)?aboveWeeks(crop(a.crop),a):weeks.slice(a.from,a.to+1).filter(i=>crop(a.crop).w[i]<a.amount)):[]
 return <article className="reviewItem">
 <div className="requestTitle">{r.crop&&<Thumb c={crop(r.crop)}/>}<div><h3>{r.name}</h3>
 <small>{r.reply?'Example reply':history?'Approved in preview':highlightChange(delta)}</small></div>
 {!r.reply&&a&&!declined(a)&&<button onClick={()=>editRequest(r,show)} aria-label={'Edit '+r.name}>{icon(Pencil,{size:15})} Edit</button>}</div>
 {prior&&<p className="old">Was {requestLine(b)}</p>}
 {!b&&a?.crop&&a.kind==='weekly'&&derived(a)&&<p className="old">Farm’s estimate {amount(crop(a.crop),estimate(crop(a.crop)))}/week · <b>yours {amount(crop(a.crop),a.amount)}</b></p>}
 {!b&&a?.crop&&!derived(a)&&<p className="old">Planned: {plannedText(a)}</p>}
 {favLine(r)&&<p className="favNote">{favLine(r)}{r.only?' · we’ll pick these when we can':''}</p>}
 {(r.crop||r.mix)&&<p className="askLine">{!a&&declined(b)?'Restore interest · '+span(b.from,b.to):requestLine(r)}</p>}
 {b&&a&&b.service!==a.service&&b.service!=null&&<p className="old">{serviceLine(b)}</p>}
 {r.service!=null&&<p>{serviceLine(r)} · To confirm</p>}
 {b&&a&&b.note!==a.note&&b.note&&<p className="old">Was: {short(b.note)}</p>}
 {r.note&&<p className="usertext">{r.note}</p>}
 {b&&a&&b.note&&!a.note&&<p>Note removed</p>}
 {r.reply?<p className="reply"><b>{G}</b><br/>{r.reply}</p>:<div className="requestTail">
 <span>{cost?'Est. '+cost+(a.from!==a.to?'/week':''):''}{!!extra.length&&<b>Above plan · {extra.length} {extra.length===1?'week':'weeks'}</b>}</span>
 {history?<button onClick={()=>show({type:'remove',r,approved:true})}>{declined(r)?'Restore interest':'Withdraw'}</button>:<button onClick={()=>revert(delta)}>{icon(b||declined(r)?Undo2:Trash2,{size:15})}{b||declined(r)?'Undo':'Remove'}</button>}</div>}
 </article>
}
function Review({show,requests,approved,changes,update,confirm,browse,receipts,history,undoDerived}){
 const reviewing=!!changes.length&&!history
 const lines=changes.map(x=>x.after)
 const sameWeeks=lines.length>1&&lines.every(r=>r?.crop&&!declined(r)&&r.from===lines[0]?.from&&r.to===lines[0]?.to)
 const estimate=sameWeeks?lines.reduce((sum,r)=>sum+Math.round((r.amount*crop(r.crop).p+1e-8)*100),0)/100:0
 const undo=({before:b,after:a})=>{
  if(derived(a||b))return undoDerived({before:b,after:a})
  const rest=requests.filter(r=>r.id!==(a||b).id)
  update(b?[b,...rest]:rest)
 }
 const confirms=changes.filter(d=>d.after?.kind==='confirm')
 if(reviewing)return <div className="reviewPage">
 <p>For {G} · Not an order</p>
 {changes.filter(d=>d.after?.kind!=='confirm').map(delta=><RequestCard key={(delta.after||delta.before).id} {...{delta,show,revert:undo}}/>)}
 {confirms.length>0&&<article className="reviewItem confirmCard"><div className="requestTitle"><div><h3>At the farm’s estimate · {confirms.length} {confirms.length===1?'crop':'crops'}</h3><small>No figures change. {G} plans on the farm’s estimate for you.</small></div></div>
 {confirms.map(({after:a})=><button key={a.id} className="confirmRow" onClick={()=>editRequest(a,show)}><Thumb c={crop(a.crop)}/><span><b>{a.name}</b><small>{[a.months?monthsLine(a):'',favLine(a)].filter(Boolean).join(' · ')||'All season'}</small></span>{icon(Pencil,{size:15})}</button>)}</article>}
 <button className="another" onClick={browse}>{icon(Plus,{size:16})} Add another crop</button>
 <div className="approveBar">
 {sameWeeks&&<div className="pair reviewSum"><span>Estimate for {span(lines[0].from,lines[0].to)}</span><strong>{dollars(estimate)}{lines[0].from!==lines[0].to?'/week':''}</strong></div>}
 <p className="fine">Preview only. Nothing will be sent.</p>
 <CTA onClick={confirm}>Approve &amp; send {changes.every(x=>derived(x.after||x.before))?'my usual weeks':<>{changes.length} {changes.some(x=>x.before)?(changes.length===1?'change':'changes'):(changes.length===1?'request':'requests')}</>}</CTA>
 </div>
 </div>
 return <div className="reviewPage">
 {changes.length>0&&<button className="secondary" onClick={()=>show({type:'requests'})}>Review {changes.length} pending {changes.length===1?'change':'changes'} {icon(ArrowRight)}</button>}
 {!changes.length&&<p>{approved.length>1?'No pending changes.':'Your requests and '+G+'’s replies appear here.'}</p>}
 {approved.filter(r=>!changes.some(d=>d.before?.id===r.id)).map(r=><RequestCard key={r.id} delta={{after:r}} history show={show}/>)}
 <button className="secondary" onClick={()=>show({type:'idea'})}>{icon(Plus)} Suggest another crop</button>
 {SNAP.sample&&<button className="sampleLink" onClick={()=>show({type:'farm'})}>Successions inbox preview {icon(ArrowRight,{size:16})}</button>}
 </div>
}
function FarmPreview({receipts,show}){
 const [index,set]=state(0)
 const batch=receipts[index]
 if(!batch)return null
 return <div className="farmPreview">
 <p className="fine">Preview only · One inbox item and one email per approval.</p>
 {receipts.length>1&&<div className="pair"><button disabled={!index} onClick={()=>set(index-1)}>Newer</button><span>{index+1} of {receipts.length}</span><button disabled={index===receipts.length-1} onClick={()=>set(index+1)}>Older</button></div>}
 <h3>{icon(Inbox)} Successions inbox</h3>
 <div className="inboxEntry"><b>{batch.subject}</b>
 {batch.lines.map((s,i)=><p key={i}>{s}</p>)}
 <details><summary>Full request details {icon(ChevronDown)}</summary>
 {batch.changes.map(({before:b,after:a},i)=><div key={i} className="fullNote"><b>{(a||b).name} · {highlightChange({before:b,after:a})}</b>
 {b&&<p>Before: {[requestLine(b),serviceLine(b),b.note].filter(Boolean).join(' · ')}</p>}
 {a&&<p>{[requestLine(a),serviceLine(a),a.note].filter(Boolean).join(' · ')}</p>}</div>)}</details></div>
 <button className="secondary balanceLink" onClick={()=>show({type:'balance'})}>Review demand in Successions {icon(ArrowRight)}</button>
 <h3>{icon(Mail)} Email to {G}</h3>
 <div className="briefEmail"><b>{batch.subject}</b>{batch.lines.slice(0,3).map((s,i)=><p key={i}>{s}</p>)}
 {batch.lines.length>3&&<p>+ {batch.lines.length-3} more in the planner</p>}
 <span>Review in Successions.</span></div>
 </div>
}

// Owner-only prototype. These illustrative planning inputs are never inferred from the kitchen's share.
function inboxGroups(receipts:Receipt[]){
 const latest=new Map()
 for(const receipt of receipts)for(const delta of receipt.changes){
  const r=delta.after||delta.before
  if(!latest.has(r.id))latest.set(r.id,{...delta,revision:receipt.id})
 }
 const groups=new Map()
 for(const item of latest.values()){
  const r=item.after||item.before
  const key=r.crop||String(r.id)
  if(!groups.has(key))groups.set(key,{key,name:r.name,items:[],c:crop(r.crop)})
  groups.get(key).items.push(item)
 }
 return [...groups.values()].map(g=>({...g,stamp:g.key+'-'+g.items.map(x=>x.revision).join('-')}))
}
const sampleGroup=()=>({name:'Tomatoes',key:'sample',stamp:'sample',c:crop('tomato'),items:[{
 before:{name:'Tomatoes',kind:'weekly',crop:'tomato',from:13,to:15,amount:25,note:''},
 after:{name:'Tomatoes',kind:'weekly',crop:'tomato',from:13,to:15,amount:35,note:'Prefer Mocha.'}
}]})
function FarmInbox({receipts,decisions,decide,show}){
 const groups=inboxGroups(receipts)
 const [selected,select]=state(groups[0]?.key||'sample')
 const items=[...groups,sampleGroup()]
 const active=items.find(g=>g.key===selected)
 return <div className="farmDesk">
 <p className="fine">Farm preview · No live plan changes</p>
 <div className="deskLayout">
 <nav aria-label="Demand to review">
 <h3>Buyer demand</h3>
 {!groups.length&&<p>No approved requests yet. Try the two-kitchen example.</p>}
 {items.map(g=><button key={g.key} aria-pressed={g.key===selected} onClick={()=>select(g.key)}>
 <span>{g.c?<Thumb c={g.c}/>:icon(Inbox)}</span><span><b>{g.key==='sample'?'Two-kitchen example':g.name}</b>
 <small>{decisions[g.stamp]?.status||(g.key==='sample'?'Sample data':g.items.every(x=>!x.after)?'Withdrawn':g.c?'Review weekly demand':g.items[0].after.kind==='tray'?'Nursery inquiry':'Crop suggestion')}</small></span>
 {icon(ChevronRight,{size:16})}</button>)}
 {receipts.length>0&&<button className="backEmail" onClick={()=>show({type:'farm'})}>{icon(Mail)} Inbox &amp; email</button>}
 </nav>
 <ReviewCrop key={active.stamp} group={active} decision={decisions[active.stamp]} save={d=>decide(old=>({...old,[active.stamp]:d}))}/>
 </div></div>
}
const qRound=n=>Math.round(n*10)/10
function ReviewCrop({group,decision,save}){
 const {c,items}=group,example=group.key==='sample'
 const buyer=example?'Kitchen A':R
 const periods=weeks.map(i=>{
  const find=field=>items.map(x=>x[field]).find(r=>r&&r.from<=i&&r.to>=i)
  const now=find('after'),old=find('before')
  return {i,now,old}
 }).filter(p=>p.now||p.old)
 const [rows,change]=state(()=>decision?.rows||periods.map(({i,now,old})=>({
  i,ask:now?.amount??0,previous:old?.amount??0,offer:String(now?.amount??0),
  supply:example?String([60,50,65][i-13]):'',protected:example?'10':'',other:example?'20':'',otherOffer:example?'20':''
 })))
 const [result,stage]=state(decision?.status||'')
 const [method,plan]=state(decision?.method||'adjust')
 const [expanded,expand]=state(null)
 const fmt=n=>amount(c,qRound(n))
 function update(i,key,v){
  stage('')
  change(a=>a.map(r=>r.i===i?{...r,[key]:v,...(key==='other'?{otherOffer:v}:{})}:r))
 }
 function field(r,key,label,limit=99999){
  return <input type="number" inputMode={c.u==='lb'?'decimal':'numeric'} step={c.u==='lb'?0.1:1} min="0" max={limit} aria-label={label+' '+md(r.i)} value={r[key]} onChange={e=>update(r.i,key,e.target.value)}/>
 }
 const modeled=rows.map(r=>{
  const valid=['offer','otherOffer','other','protected','supply'].every(k=>r[k]!==''&&Number.isFinite(+r[k])&&+r[k]>=0&&+r[k]<=99999&&Math.abs(qRound(+r[k])-(+r[k]))<.00001&&(c.u==='lb'||Number.isInteger(+r[k])))&&Number(r.offer)<=r.ask&&Number(r.otherOffer)<=Number(r.other)
  const need=qRound(+r.protected + +r.offer + +r.otherOffer)
  const gap=valid?Math.max(0,qRound(need - +r.supply)):null
  return {...r,valid,need,gap}
 })
 const allValid=modeled.length>0&&modeled.every(r=>r.valid)
 const gapRows=modeled.filter(r=>r.gap>0)
 const counter=modeled.some(r=>+r.offer!==r.ask||+r.otherOffer!==+r.other)
 const reduction=modeled.some(r=>r.ask<r.previous)||!!c&&items.some(x=>x.after&&highlightChange(x)==='Less')
 const runs=[]
 for(const r of gapRows){
  const prev=runs.at(-1)
  if(prev&&prev.end+1===r.i&&prev.need===r.gap)prev.end=r.i
  else runs.push({start:r.i,end:r.i,need:r.gap})
 }
 const commit=status=>{save({rows,status,method,runs:allValid?runs:[]});stage(status);expand(null);requestAnimationFrame(()=>document.querySelector('.staged')?.scrollIntoView({block:'nearest'}))}
 const route=items[0].after?.kind==='tray'?'Nursery · Live trays':'Crop review'
 return <section className="balancePanel">
 <div className="pair"><h3>{group.name}</h3><small>{example?'Illustrative figures':'Chef-approved changes'}</small></div>
 {items.map(({before:b,after:a},k)=><div key={k} className="incoming">
 <b>{buyer}</b> · {highlightChange({before:b,after:a})}
 {c&&<p>{b&&<>{a&&a.from===b.from&&a.to===b.to?amount(c,b.amount):requestLine(b)} → </>}{a?requestLine(a):'Withdrawn'}</p>}
 {a?.service!=null&&<p>{serviceLine(a)} · To confirm</p>}
 {(a||b).note&&<p>{(a||b).note}</p>}</div>)}
 {!c||items.every(x=>!x.after||declined(x.after))?<>
 <p>{items.some(x=>declined(x.after))?'No demand from this kitchen for the listed weeks. Check other kitchens before reducing any unstarted run.':!items[0].after?'The kitchen withdrew this request. Review any existing commitments before changing a run.':'Route to '+route+'. No weekly planting target is inferred from a note.'}</p>
 <button className="secondary" onClick={()=>commit(c||!items[0].after?'Reviewed':route)}>{c||!items[0].after?'Mark reviewed':'Stage for '+route}</button>
 </>:<>
 <h4>Balance the weeks · {unit(c,2)}</h4>
 <p className="fine">{example?'Open a week to adjust the split between kitchens.':'Open a week to enter farm figures. Use 0 for none.'}</p>
 <div className="balanceWeeks">
 <div className="balanceHead"><span>Week</span><span>Need</span><span>Forecast</span><span>Balance</span></div>
 {modeled.map(r=><section className="balanceWeek" key={r.i}>
 <button className="weekTotal" aria-expanded={expanded===r.i} aria-label={'Review week of '+md(r.i)} onClick={()=>expand(expanded===r.i?null:r.i)}>
 <b>{md(r.i)}</b><span>{r.valid?r.need:'–'}</span><span>{r.supply!==''?r.supply:'–'}</span>
 {r.valid?<strong className={r.gap?'shortage':''}>{r.gap?fmt(r.gap)+' short':r.need===+r.supply?'Covered':fmt(+r.supply-r.need)+' left'}</strong>:<span>Enter</span>}{icon(ChevronDown,{size:15})}</button>
 {expanded===r.i&&<div className="splitEdit">
 <div className="supply"><label>Farm forecast{field(r,'supply','Farm forecast')}</label><label>Protected{field(r,'protected','Protected')}</label></div>
 <p className="fine">Protected = commitments outside these two kitchens.</p>
 <div className="splitRow labels"><span>Kitchen</span><span>Requested</span><span>Proposed</span></div>
 <div className="splitRow"><span>{buyer}</span><b>{r.ask}</b>{field(r,'offer',buyer+' proposal',r.ask)}</div>
 <div className="splitRow"><span>Kitchen B</span>{field(r,'other','Kitchen B request')}{field(r,'otherOffer','Kitchen B proposal',Number(r.other))}</div>
 {r.valid?<small>{fmt(r.need)} needed · {fmt(+r.supply)} forecast</small>:<small>Enter nonnegative {c.u==='lb'?'weights (one decimal max)':'whole amounts'}. Don’t exceed either request.</small>}
 {rows.some(x=>x.i!==r.i&&x.supply===''&&x.protected===''&&x.other==='')&&r.valid&&<button type="button" className="repeatInputs" onClick={()=>{change(rows.map(x=>x.i!==r.i&&x.supply===''&&x.protected===''&&x.other===''?{...x,supply:r.supply,protected:r.protected,other:r.other,otherOffer:r.otherOffer}:x));stage('')}}>Copy farm figures to blank weeks</button>}
 </div>}
 </section>)}</div>
 {allValid&&<div className="proposal">
 <h4>{runs.length?'Extra harvest needed':'No extra planting needed'}</h4>
 {runs.length>0&&<p className="runLines">{runs.map(r=><b key={r.start}>{span(r.start,r.end)}: +{fmt(r.need)}{r.start===r.end?'':'/wk'}</b>)}</p>}
 {runs.length>0&&<label>Review in Successions<select value={method} onChange={e=>{stage('');plan(e.target.value)}}><option value="adjust">Resize or retime an existing run</option><option value="new">Try an additional succession</option><option value="switch">Compare a crop or variety change</option></select></label>}
 {counter&&<p>Partial offer. Confirm the revised split with the kitchens.</p>}
 {reduction&&<p>Demand fell. Review any unstarted run before reducing it.</p>}
 {runs.length>0&&<p>Check timing, beds, yield and seed before planting.</p>}
 </div>}
 <div className="farmActions"><button onClick={()=>commit('On hold')}>Hold</button><CTA disabled={!allValid} onClick={()=>commit(runs.length?'Succession draft':counter?'Offer drafted':'Demand reviewed')}>{!allValid?'Complete weekly figures':runs.length?'Stage succession draft':counter?'Stage revised offer':'Mark covered'}</CTA></div>
 </>}
 {result&&<div role="status" className="staged"><b>{result}</b>{result==='Succession draft'&&<span>{method==='adjust'?'Check an existing run':method==='new'?'New succession':'Compare a substitution'} · {group.name} · {runs.map(r=>span(r.start,r.end)+': +'+fmt(r.need)+(r.start===r.end?'':'/wk')).join(' · ')}</span>}<span>Preview only. No farm records or outgoing messages changed.</span></div>}
 </section>
}
function Modal({m,show,t,requests,update,approved,changes,receipts,approve,browse,decisions,decide,setup,setUsual,setPick,undoDerived}){
 const ref=useRef(null),type=m.type
 // A double tap on Approve must not land on Done in the receipt that replaces it.
 const opened=useRef(performance.now())
 const late=f=>()=>{if(performance.now()-opened.current>600)f()}
 useLayoutEffect(()=>{let d=ref.current;d.showModal();d.querySelector('input[type=search]')?.focus();return ()=>d.close()},[])
 const close=()=>show(m.returnTo?{type:m.returnTo}:null)
 const save=r=>{r.id??=Date.now();update([r,...requests.filter(x=>x.id!==r.id)]);show({type:'requests'})}
 const titles={find:'Find a crop',date:'Pick a service date',jump:m.weeks?'Choose a week':'Choose a month',text:'Text '+G,requests:changes.length&&!m.history?(changes.some(x=>x.before)?'Review changes':changes.length===1?'Review request':'Review requests'):'Your requests',idea:'Suggest a crop',tray:'Request trays',weekly:m.intent==='more'?'Request more':m.intent==='less'?'Request less':m.intent==='preference'?'Request variety':'Edit request',remove:declined(m.r)?'Restore interest?':'Withdraw request?',farm:'Farm preview',receipt:'Approved in preview',usual:'Your usual · '+(item(m.id)?.n||'')}
 const balance=type==='balance'||(type==='farm'&&!receipts.length)
 return <dialog className={balance?'balanceDialog':''} ref={ref} aria-labelledby="dialogName" onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
 <div className="sheet"><div className="pair dialogHead"><h2 id="dialogName">{balance?'Successions inbox':titles[type]}</h2><button aria-label="Close" onClick={close}>{icon(X,{size:21})}</button></div>
 {type==='jump'&&<MonthJump m={m}/>}
 {type==='find'&&<FindCrop {...{m,show}}/>}
 {type==='weekly'&&<WeeklyRequest modal={{...m,others:requests}} save={save}/>}
 {['idea','tray'].includes(type)&&<Idea modal={m} save={save}/>}
 {type==='text'&&<TextDraft t={t} service={m.service}/>}
 {type==='date'&&<DayPicker m={m}/>}
 {type==='remove'&&<><p>{m.r.name} · {requestLine(m.r)||m.r.note}</p><CTA onClick={()=>{update(requests.filter(r=>r.id!==m.r.id));show({type:'requests'})}}>{declined(m.r)?'Review restored interest':'Review withdrawal'}</CTA><button className="cancel" onClick={()=>show({type:'requests'})}>Keep request</button></>}
 {type==='requests'&&<Review {...{show,requests,approved,changes,update,browse,receipts,history:m.history,confirm:approve,undoDerived}}/>}
 {type==='usual'&&item(m.id)&&<div className="usualSheet">{setup.picks[m.id]==='yes'?<UsualEditor c={item(m.id)} u={usualOf(setup,m.id)} change={u=>setUsual(m.id,u)}/>:<CTA onClick={()=>setPick(m.id,'yes')}>{icon(Check)} I’m interested</CTA>}{setup.picks[m.id]==='yes'&&<button className="cancel" onClick={()=>{setPick(m.id,'no');close()}}>Not for us</button>}<CTA onClick={close}>Done</CTA></div>}
 {type==='receipt'&&<div className="receipt"><p><b>{receipts[0].subject}</b></p><p>Preview complete. No live email or planner update was sent.</p><CTA onClick={late(browse)}>Done</CTA>{SNAP.sample&&<button className="sampleLink" onClick={late(()=>show({type:'farm'}))}>View farm inbox &amp; email {icon(ArrowRight,{size:16})}</button>}</div>}
 {type==='farm'&&receipts.length>0&&<FarmPreview receipts={receipts} show={show}/>}
 {balance&&<FarmInbox {...{receipts,show,decisions,decide}}/>}
 </div></dialog>
}
function App(){
 const [setup,setSetup]=state(null)
 const [guiding,guide]=state(true)
 const [note,writeNote]=state('')
 const [temporary,offline]=state(false)
 const [limited,limit]=state(true)
 const pendingWrite=useRef(null),busy=useRef(false)
 useEffect(()=>{
  // Setup picks are kept for this link only. Stage 1 keeps them on the phone; #712 will keep them with the link.
  // The interview opens on arrival until the chef has finished it once (owner's word Dec 18, 3:28 pm); a skipped or paused visit opens on it again, where it was left.
  loadSetup(SNAP).then(({data,durable})=>{offline(!durable);guide(!data||!(data.finished||data.status==='done'));setSetup(data||initialSetup)})
 },[])
 async function persist(data){
  setSetup(data)
  pendingWrite.current=data
  if(busy.current)return
  busy.current=true
  while(pendingWrite.current){
   const next=pendingWrite.current
   pendingWrite.current=null
   offline(!(await saveSetup(SNAP,next)))
  }
  busy.current=false
 }
 const [modal,view]=state(null),[unread,mark]=state(!!SNAP.sample)
 const [manual,keep]=state<Inquiry[]>(SNAP.sample&&crop('pepper')?[{id:1,name:'Peppers',crop:'pepper',kind:'weekly',amount:10,from:13,to:16,note:'Mostly Mellow Star, please.',reply:'I’m planning on 10 lb a week for you. Text me Monday and I’ll confirm the shishitos in that week’s pick.'}]:[])
 // The chef's usual weeks, favourites and months live in the setup; their requests are worked out from it, never typed twice.
 const requests=setup?[...manual,...usualRequests(setup)]:manual
 const update=list=>keep(list.filter(r=>!derived(r)))
 const [approved,commit]=state<Inquiry[]>(manual)
 const [receipts,store]=state<Receipt[]>([])
 const [decisions,decide]=state({})
 const changes=changed(approved,requests)
 const gate=useRef(false)
 const show=m=>{if(m?.type==='requests'){gate.current=false;if(!changes.length||m.history)mark(false)}view(m)}
 const approve=()=>{
  if(!changes.length||gate.current||modal?.type!=='requests')return
  gate.current=true
  const batch=receiptOf(changes)
  store([batch,...receipts]);commit(requests);show({type:'receipt'})
 }
 if(!setup)return <div className="loadingKitchen" role="status"><Mark/> {FARM}</div>
 const setUsual=(id,u)=>persist({...setup,usual:{...(setup.usual||{}),[id]:u}})
 const setPick=(id,a)=>persist({...setup,picks:{...setup.picks,[id]:a}})
 const dismissHint=()=>persist({...setup,hinted:true})
 // Undo on a usual-week line puts the choice back: a changed week returns to the farm's estimate; a confirmation or tray line is set aside for later.
 const undoDerived=({before:b,after:a})=>{const r=a||b,id=r.crop||r.mix;if(!a)setPick(id,'yes');else if(a.kind==='weekly')setUsual(id,{...usualOf(setup,id),amount:null});else setPick(id,'later')}
 const openGuide=()=>{if(setup.step>=choices.length)persist({...setup,step:0});guide(true);window.scrollTo(0,0)}
 const finish=(complete,idea='')=>{
  persist({...setup,status:complete||setup.finished?'done':'paused',finished:!!(setup.finished||complete)})
  limit(true);guide(false);window.scrollTo(0,0)
  if(idea.trim()){
   update([{id:Date.now(),kind:'idea',name:'Crop or variety suggestion',note:idea.trim()},...requests])
   writeNote('');show({type:'requests'})
  }
 }
 if(guiding)return <Walkthrough {...{setup,persist,finish,temporary,setUsual}}/>
 return <Harvest {...{show,unread,modal,requests,update,approved,changes,receipts,approve,decisions,decide,setup,openGuide,limited,limit,temporary,setUsual,setPick,dismissHint,undoDerived}}/>
}
let crops:Crop[]=[],mixes:any[]=[],SNAP:any,R='',FARM='',G='',seasonLabel='',updatedLabel='',trayPrice=''
let varieties:Record<string,[string,string][]>={},hints:Record<string,string>={}
let weeks:number[]=[],mondayDates:Date[]=[],monthNames:string[]=[],august=0,inSeason=false
const filters=['Vegetables','Flowers','Microgreens']
// The snapshot is the only source. Week indices exist only inside this page; requests leave it with real Mondays (stage 2).
function init(raw){
 SNAP=Snap.clean(raw)
 R=SNAP.restaurant.name;FARM=SNAP.farm.name||'Little River Farm';G=SNAP.farm.grower||FARM
 mondayDates=SNAP.mondays.map(d=>new Date(d+'T00:00:00Z'))
 weeks=mondayDates.map((_,i)=>i)
 monthNames=mondayDates.map(d=>d.toLocaleString('en-US',{month:'long',timeZone:'UTC'}))
 crops=SNAP.crops.map(c=>{const on=weeks.filter(i=>c.weekly[i]);return {id:c.id,n:c.name,u:c.unit,p:c.price,w:c.weekly,photo:c.photo,kind:c.kind,word:c.countWord,first:on[0],last:on.at(-1),peak:Math.max(...c.weekly)}})
 varieties=Object.fromEntries(SNAP.crops.filter(c=>c.varieties).map(c=>[c.id,c.varieties.map(v=>[v.photo,v.name])]))
 hints=Object.fromEntries(SNAP.crops.filter(c=>c.hint).map(c=>[c.id,c.hint]))
 const years=[...new Set(mondayDates.map(d=>d.getUTCFullYear()))]
 seasonLabel=years.length>1?years[0]+'–'+String(years.at(-1)).slice(2):String(years[0])
 updatedLabel=SNAP.updated?new Date(SNAP.updated+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):''
 trayPrice=SNAP.trays?'About '+dollars(SNAP.trays.price)+'/tray':''
 const today=Date.now(),current=weeks.find(i=>mondayDates[i].getTime()+7*864e5>today)
 august=current!=null&&current>0?current:Math.min(...crops.map(c=>c.first))
 // From the first harvest on, the page opens on this week; before it, on the season (owner's word, Dec 18, round 7).
 const opening=Math.min(...crops.map(c=>c.first))
 inSeason=current!=null&&today>=mondayDates[opening].getTime()
 months=weeks.filter(i=>!i||ym(i)!==ym(i-1))
 endDay=weeks.length*7-1
 // Microgreens: one card for each the farm offers, by the tray (round 8). A snapshot without a list keeps the one tray card.
 mixes=(SNAP.trays?.mixes||[]).map(x=>({id:'m:'+x.id,n:x.name,photo:x.photo||SNAP.trays.photo,u:'tray',p:SNAP.trays.price,w:weeks.map(()=>1),kind:'micro',mix:true,first:0,last:weeks.length-1,peak:1}))
 // Three sections, in the calendar's order: Vegetables, Flowers, Microgreens.
 choices=[...crops.filter(c=>c.kind!=='flower'),...crops.filter(c=>c.kind==='flower'),...(mixes.length?mixes:SNAP.trays?[{id:'tray',n:'Microgreens',photo:SNAP.trays.photo}]:[])]
}
const date=i=>mondayDates[i]
const ym=i=>date(i).toISOString().slice(0,7)
const month=i=>monthNames[i].slice(0,3)
const day=i=>date(i).getUTCDate()
const md=i=>month(i)+' '+day(i)
const span=(x,y)=>x===y?md(x):md(x)+' – '+(month(x)===month(y)?day(y):md(y))
const dollars=n=>'$'+(Math.round((n+1e-8)*100)/100).toFixed(2)
const price=c=>dollars(c.p)+(c.u==='each'?' each':'/'+c.u)
const unitWords={tray:['tray','trays'],lb:['lb','lb'],head:['head','heads'],bunch:['bunch','bunches'],stem:['stem','stems'],each:['each','each'],pint:['pint','pints'],oz:['oz','oz']}
const unit=(c,v)=>(c.word||unitWords[c.u]||[c.u,c.u])[v===1?0:1]
const amount=(c,v)=>v+' '+unit(c,v)
const crop=id=>crops.find(c=>c.id===id)
const minimum=(c,a,b)=>Math.min(...c.w.slice(a,b+1))
const plannedText=r=>{
 const c=crop(r.crop),values=c.w.slice(r.from,r.to+1),lo=Math.min(...values),hi=Math.max(...values)
 return (lo===hi?amount(c,lo):lo+'–'+amount(c,hi))+(r.from!==r.to?'/week':'')
}
const windows=c=>weeks.filter(i=>c.w[i]&&!c.w[i-1]).map(i=>[i,weeks.find(j=>j>=i&&!c.w[j+1])])
const next=(c,t)=>weeks.find(i=>i>t&&c.w[i])
function cue(c,t){
 if(!c.w[t])return t>c.last?'Finished':(t<c.first?'Starts ':'Back ')+md(next(c,t))
 if(t===c.last)return 'Last week'
 if(!c.w[t+1])return 'Last pick until '+md(next(c,t))
 if(t===c.first)return 'First harvest'
 if(!c.w[t-1])return 'Back this week'
 if(c.w[t+1]!==c.w[t])return amount(c,c.w[t+1])+' next week'
 const until=weeks.find(i=>i>t&&c.w[i]!==c.w[t])??weeks.length
 return until===t+2?'Same next week':'Steady through '+md(until-1)
}
const icon=(I,props={})=><I size={18} strokeWidth={1.8} aria-hidden="true" {...props}/>
const Mark=()=><span className="mark" aria-hidden="true"/>
function Photo({id,alt='',cls=''}){
 const [err,fail]=state(false)
 return err||!id?<span className={'missing '+cls} role="img" aria-label={alt||'Photo unavailable'}>{icon(Leaf)}</span>:<img className={cls} src={photoURL(id)} alt={alt} decoding="async" onError={()=>fail(true)}/>
}
let months:number[]=[],endDay=0,choices:any[]=[]
const photoURL=id=>(window as any).CHEF_PHOTOS?.[id]||'/photos/'+id+'.jpg'
const inMonth=m=>weeks.filter(i=>ym(i)===ym(m))
const monthOf=i=>{let r=months[0];for(const m of months)if(m<=i)r=m;return r}
// The month a service day falls in; a day before the first Monday's month belongs to the first month.
const monthAt=n=>{const k=dayDate(n).toISOString().slice(0,7);return months.find(m=>ym(m)===k)??monthOf(Math.min(weeks.length-1,Math.floor(n/7)))}
const monthName=i=>monthNames[i]
function MonthKeys({c=null,active=null,select}){
 return <div className="monthKeys">{months.map(m=>{
   const dates=inMonth(m)
   const count=c?dates.filter(i=>c.w[i]).length:dates.length
   const status=!count?'empty':count===dates.length?'all':'some'
   return <button type="button" key={m} disabled={!count} aria-pressed={active===m} className={c?status:'plainMonth'} aria-label={(c?c.n+', ':'')+monthName(m)+(c?', '+count+' of '+dates.length+' weeks':'')} onClick={()=>select(m)}><span>{month(m)}</span></button>
 })}</div>
}
function useDates(c,initial,week=null){
 const [m,change]=state(initial)
 const [selection,pick]=state(week!=null&&c.w[week]?[week]:[])
 const starts=inMonth(m).filter(i=>c.w[i])
 const from=selection.length?Math.min(...selection):starts[0]??m
 const to=selection.length?Math.max(...selection):starts.at(-1)??inMonth(m).at(-1)
 const range=weeks.slice(from,to+1)
 const missing=range.filter(i=>!c.w[i])
 const blocked=week!=null&&!c.w[week]&&m===initial&&!selection.length
 return {m,change,selection,pick,from,to,range,missing,blank:!selection.length&&(blocked||missing.length>0),blocked,week}
}
function Dates({c,d}){
 const {m,change,selection,pick,from,to,range,missing}=d
 const waiting=selection.length===1
 const switchTo=k=>{if(m===k)return;change(k);if(!waiting)pick([])}
 const selectWeek=i=>pick(waiting&&selection[0]!==i?[selection[0],i]:[i])
 const soon=next(c,d.blocked?d.week:inMonth(m).at(-1))
 const firsts=range.filter(i=>trickle(c,i))
 const full=range.filter(i=>!trickle(c,i))
 const low=full.length&&firsts.length?Math.min(...full.map(i=>c.w[i])):minimum(c,from,to)
 const high=Math.max(...c.w.slice(from,to+1))
 const cost=dollars(low*c.p)
 return <div className="calendar">
 <MonthKeys c={c} active={m} select={switchTo}/>
 <div className="pair monthTitle"><b>{monthName(m)}</b><span>Weeks starting Monday</span></div>
 <div className="weekKeys">{inMonth(m).map(i=><button key={i} type="button" disabled={!c.w[i]} aria-label={md(i)+', '+(c.w[i]?amount(c,c.w[i]):'none planned')} aria-pressed={!d.blank&&i>=from&&i<=to&&!!c.w[i]} onClick={()=>selectWeek(i)}><span>{md(i)}</span>{trickle(c,i)?<strong className="trickle">{trickleWord(c,i).split(' ')[0]}</strong>:<strong>{c.w[i]||'–'}</strong>}<span>{!c.w[i]?'None':trickle(c,i)?'picks':unit(c,c.w[i])}</span></button>)}</div>
 {!d.blank&&<div className="hint">{waiting?'Starts '+md(from)+'. Tap another Monday to extend.':'Choose one Monday, or the first and last.'}</div>}
 {d.blank?<div className="selection gapInfo"><b>{d.blocked?'None planned for '+md(d.week):!high?'None planned in '+monthName(m):'Available '+range.filter(i=>c.w[i]).map(md).join(' and ')}</b>
 {(!high||d.blocked)?soon!=null?<button type="button" className="adjust" onClick={()=>{change(monthOf(soon));pick([soon])}}>Next available: {md(soon)} {icon(ArrowRight,{size:16})}</button>:<p>The season ended {md(c.last)}.</p>:<p>Choose a Monday to skip the break in harvest.</p>}</div>:<div className="selection" aria-live="polite"><div className="pair"><b>{span(from,to)} · {range.length} week{range.length>1?'s':''}</b>{selection.length>0&&<button type="button" onClick={()=>pick([])}>Reset</button>}</div>
 {missing.length>0?<span className="warn">No harvest: {missing.map(md).join(', ')}</span>:<div className="portion"><div><strong>{amount(c,low)}</strong>{range.length>1?(high>low?' or more each week':' each week')+(firsts.length&&full.length?' from '+md(full[0]):''):''}</div><span>Est. {high>low?'from ':''}<b>{cost}</b>{range.length>1?'/wk':''}</span></div>}
 {high>low&&low>0&&<span>Up to {amount(c,high)} on some weeks.</span>}{full.length>0&&firsts.length>0&&<span>{' '}{trickleWord(c,firsts[0])} {firsts.map(md).join(', ')}: a small amount.</span>}
 </div>}</div>
}
function DemandActions({d,c,show,requests,pref='',decline,preferenceOnly=false}){
 if(d.blank)return null
 const named=requests.filter(r=>!derived(r))
 const existing=named.find(r=>r.crop===c.id&&!r.reply&&r.from===d.from&&r.to===d.to)
 const overlap=!existing&&named.find(r=>r.crop===c.id&&!r.reply&&r.from<=d.to&&r.to>=d.from)
 if(overlap)return preferenceOnly?null:<button className="secondary" onClick={()=>show({type:'requests'})}>Review overlap · {span(overlap.from,overlap.to)} {icon(ArrowRight)}</button>
 const opts=existing?{...existing,service:d.service??existing.service,note:pref&&!existing.note.includes(pref)?[existing.note,'Prefer '+pref+' if available.'].filter(Boolean).join(' '):existing.note}:undefined
 const intent=action=>show({type:'weekly',c,w:d.from,end:d.to,pref,edit:opts,service:d.service,intent:action})
 const canLower=(existing?.amount??Math.max(...d.range.map(i=>c.w[i])))>(c.u==='lb'?.1:1)
 const skip=()=>decline({id:existing?.id??Date.now(),kind:'weekly',crop:c.id,name:c.n,amount:0,from:d.from,to:d.to,note:'',service:null})
 const keep=pref&&!declined(existing)&&!d.missing.length&&d.range.every(i=>c.w[i]===c.w[d.from])
 if(preferenceOnly)return keep?<button className="preferOnly" onClick={()=>intent('preference')}>Request {pref} {icon(ArrowRight,{size:15})}</button>:null
 return <div className="demandActions">
 <div className="demandPair">
 <button className="more" onClick={()=>intent('more')}>{icon(Plus)}Request more</button>
 {canLower&&<button className="less" onClick={()=>intent('less')}>{icon(Minus)}Request less</button>}
 </div>
 {declined(existing)?<button className="skipWeeks" onClick={()=>show({type:'requests'})}>Not interested · Review {icon(ChevronRight,{size:15})}</button>:<button className="skipWeeks" onClick={skip}>Not interested <span>· {span(d.from,d.to)}</span></button>}
 </div>
}

function CTA({onClick,children,disabled=false,type='button'}:any){return <button type={type} className="primary" disabled={disabled} onClick={onClick}>{children}</button>}

// The published forecast is indexed by Monday. Service days are context, never seven new forecasts.
const dayDate=n=>new Date(mondayDates[0].getTime()+n*864e5)
const serviceLabel=n=>dayDate(n).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
const weekEnd=i=>dayDate(Math.min(endDay,i*7+6)).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
const monthLabel=i=>dayDate(i).toLocaleDateString('en-US',{month:'long',timeZone:'UTC'})
const modes=['Season','Month','Week','Day']
const seasons=c=>windows(c).map(([a,b])=>span(a,b)).join(' · ')
const available=(c,m)=>inMonth(m).filter(i=>c.w[i])
const initialSetup={step:0,picks:{},status:'picking'}
const pickLabels={yes:'Interested',no:'Not interested',later:'Decide later'}
// Round 8: the chef's usual week, favourite varieties and months, asked on the crop's card in the first visit and kept at the top of its page.
const usualOf=(setup,id):Usual=>setup?.usual?.[id]||{}
const item=id=>crops.find(c=>c.id===id)||mixes.find(x=>x.id===id)
const derived=r=>/^[uct]:/.test(String(r?.id??''))
// The farm's estimate of a usual week: the middle of the crop's full weeks for this restaurant (first and last picks left out), rounded down to a step.
function estimate(c){
 const full=c.w.map((v,i)=>v>0&&!trickle(c,i)?v:0).filter(Boolean).sort((a,b)=>a-b)
 const mid=full.length?full[Math.floor((full.length-1)/2)]:c.peak
 if(c.u!=='lb')return Math.max(1,Math.floor(mid))
 return mid<10?Math.max(.5,Math.floor(mid*2)/2):Math.floor(mid)
}
const stepOf=c=>c.u==='lb'&&!c.mix&&estimate(c)<10?.5:1
const monthsFor=c=>months.filter(m=>c.mix||available(c,m).length>0)
const inMonths=(u,i)=>!u.months||u.months.includes(ym(i))
// One weekly request per run of chosen months.
function runsOf(c,u){
 const out=[]
 let cur=null,prev=-2
 for(const m of monthsFor(c)){
  if(u.months&&!u.months.includes(ym(m)))continue
  const k=months.indexOf(m),wk=inMonth(m).filter(i=>c.mix||c.w[i]>0)
  if(!wk.length)continue
  if(cur&&k===prev+1)cur.to=wk.at(-1)
  else{cur={from:wk[0],to:wk.at(-1)};out.push(cur)}
  prev=k
 }
 return out
}
const aboveWeeks=(c,r)=>weeks.slice(r.from,r.to+1).filter(i=>c.w[i]>0&&c.w[i]<r.amount)
// What reaches the farm, worked out from the setup: unchanged = a confirmation of the farm's estimate; changed = a new weekly total per run; favourites ride on the line.
function usualRequests(setup){
 const out=[]
 for(const c of [...crops,...mixes]){
  if(setup.picks[c.id]!=='yes')continue
  const u=usualOf(setup,c.id)
  const favs=(u.favs||[]).filter(f=>(varieties[c.id]||[]).some(([,n])=>n===f))
  const extra:any={}
  if(favs.length)extra.varieties=favs
  if(favs.length&&u.only)extra.only=true
  if(u.months)extra.months=u.months
  const runs=runsOf(c,u)
  if(!runs.length)continue
  if(c.mix){for(const r of runs)out.push({id:'t:'+c.id+':'+r.from,kind:'tray',mix:c.id,name:'Microgreens · '+c.n,amount:u.amount??1,from:r.from,to:r.to,note:'',...extra});continue}
  if(u.amount!=null&&u.amount!==estimate(c)){for(const r of runs)out.push({id:'u:'+c.id+':'+r.from,kind:'weekly',crop:c.id,name:c.n,amount:u.amount,from:r.from,to:r.to,note:'',service:null,...extra});continue}
  out.push({id:'c:'+c.id,kind:'confirm',crop:c.id,name:c.n,from:runs[0].from,to:runs.at(-1).to,note:'',...extra})
 }
 return out
}
function usualText(c,setup){
 const u=usualOf(setup,c.id)
 const changed=u.amount!=null&&u.amount!==estimate(c)
 const head=changed?'Your usual: '+amount(c,u.amount)+'/wk':'Yours · farm’s estimate'
 const favs=u.favs||[]
 return [head,favs.length?'♥ '+favs[0]+(favs.length>1?' +'+(favs.length-1):''):'',u.months?monthsLine(u):''].filter(Boolean).join(' · ')
}
function UsualEditor({c,u,change}){
 const est=c.mix?null:estimate(c),step=stepOf(c)
 const v=u.amount??est??1
 const changed=!c.mix&&u.amount!=null&&u.amount!==est
 const sel=monthsFor(c)
 const aboveList=changed?weeks.filter(i=>c.w[i]>0&&inMonths(u,i)&&c.w[i]<v):[]
 const above=aboveList.length
 const aboveMonths=[...new Set(aboveList.map(month))].join(', ')
 const vs=varieties[c.id]||[],favs=u.favs||[]
 const set=patch=>change({...u,...patch})
 const bump=d=>{const n=Math.max(step,Math.round((v+d*step)*10)/10);set({amount:!c.mix&&n===est?null:n})}
 // A field to type the exact amount, between two big keys (owner's word Dec 18, 3:12 pm). It takes the figure when the chef leaves it or presses Enter.
 const [draft,write]=state(String(v))
 useEffect(()=>write(String(v)),[v])
 const weighted=c.u==='lb'
 const typed=Number(draft.trim().replace(',','.'))
 const fits=Number.isFinite(typed)&&typed>0&&typed<=9999&&(weighted?/^\d*([.,]\d)?$/:/^\d+$/).test(draft.trim())
 const take=()=>{if(!fits){write(String(v));return}const n=Math.round(typed*10)/10;set({amount:!c.mix&&n===est?null:n})}
 return <div className="usual">
 <div className="usualRow"><div className="usualLabel"><b>{c.mix?'Trays a week':'Your usual week'}</b>
 <small>{c.mix?'Grown to order · '+trayPrice:changed?<>Farm’s estimate {amount(c,est)} · <b className={above?'above':''}>yours {amount(c,v)}</b></>:'The farm’s estimate for you. Change it only if you need to.'}</small></div>
 <div className="usualStep"><button type="button" className="key" aria-label={'Less '+c.n} disabled={v<=step} onClick={()=>bump(-1)}>{icon(Minus,{size:22,strokeWidth:2.2})}</button><label className="amountField"><input aria-label={c.n+', '+(c.mix?'trays a week':'your usual week')} inputMode={weighted?'decimal':'numeric'} maxLength={6} value={draft} className={fits?'':'bad'} onFocus={e=>e.target.select()} onChange={e=>write(e.target.value)} onBlur={take} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();(e.target as HTMLInputElement).blur()}}}/><span>{unit(c,fits?typed:v)}</span></label><button type="button" className="key" aria-label={'More '+c.n} onClick={()=>bump(1)}>{icon(Plus,{size:22,strokeWidth:2.2})}</button></div></div>
 {changed&&<p className="usualNote">{above>0&&<span className="warn">More than the farm expects in {above} {above===1?'week':'weeks'} ({aboveMonths}). {G} will say what’s possible.</span>}<button type="button" onClick={()=>set({amount:null})}>Use the farm’s estimate</button></p>}
 {vs.length>1&&<div className="favs"><b>Favourite varieties <small>Tap for ♥</small></b>
 <div className="favRow">{vs.map(([id,n])=>{const on=favs.includes(n);return <button type="button" key={id} aria-pressed={on} aria-label={(on?'Unmark ':'Favourite ')+n} onClick={()=>set({favs:on?favs.filter(x=>x!==n):[...favs,n],only:on&&favs.length===1?false:u.only})}><span className="favPic"><Photo id={id}/>{on&&<i>{icon(Heart,{size:14,fill:'currentColor'})}</i>}</span><span>{n}</span></button>})}</div>
 {favs.length>0&&<label className="only"><input type="checkbox" checked={!!u.only} onChange={e=>set({only:e.target.checked})}/><span><b>Only these</b> We’ll pick these when we can</span></label>}</div>}
 <div className="when"><b>When</b><div className="whenPick" role="group" aria-label={'When, '+c.n}><button type="button" aria-pressed={!u.months} onClick={()=>set({months:null})}>All season</button><button type="button" aria-pressed={!!u.months} onClick={()=>set({months:u.months||sel.map(ym)})}>Some months</button></div>
 {u.months&&<div className="monthTiles">{sel.map(m=>{const on=u.months.includes(ym(m));return <button type="button" key={m} aria-pressed={on} aria-label={monthName(m)+(on?', chosen':'')} onClick={()=>{const next=on?u.months.filter(x=>x!==ym(m)):[...u.months,ym(m)];set({months:next.length?next:u.months})}}><Photo id={monthPhoto(m)}/><span>{month(m)}</span>{on&&<i>{icon(Check,{size:12,strokeWidth:3})}</i>}</button>})}</div>}</div>
 </div>
}
const section=x=>x.mix||x.id==='tray'?'Microgreens':x.kind==='flower'?'Flowers':'Vegetables'
function Walkthrough({setup,persist,finish,temporary,setUsual}){
 const {picks,step}=setup
 const [editing,edit]=state(false)
 const [review,setReview]=state(false)
 const [openGroup,group]=state('')
 const total=choices.length,c=choices[step],done=step>=total
 const selected=choices.filter(x=>picks[x.id]==='yes')
 const hidden=choices.filter(x=>picks[x.id]==='no')
 const later=choices.filter(x=>!['yes','no'].includes(picks[x.id]))
 const sets=[['yes','Interested',selected],['no','Not for us',hidden],['later','Decide later',later]]
 const [origin,remember]=state(null)
 const lastTap=useRef(0)
 // When the walk ends the chef lands on the calendar by itself (owner's word Dec 18, 2:34 pm).
 useEffect(()=>{if(done&&!review&&!editing)finish(true)},[done,review,editing])
 const jump=index=>persist({...setup,step:index,status:'picking'})
 const advance=nextPicks=>{persist({...setup,step:editing?(origin??total):step+1,picks:nextPicks||picks,status:'picking'});if(editing){edit(false);setReview(origin!==total)}}
 function pick(answer){
  if(answer==='yes')return persist({...setup,picks:{...picks,[c.id]:'yes'},status:'picking'})
  advance({...picks,[c.id]:answer})
 }
 function back(){
  if(editing){edit(false);setReview(origin!==total);jump(origin??total)}
  else if(review)setReview(false)
  else jump(Math.max(0,step-1))
 }
 useLayoutEffect(()=>{window.scrollTo(0,0)},[step,review])
 if(done&&!review)return <main className="walk"/>
 const open=!!c&&picks[c.id]==='yes'
 const tray=c?.id==='tray'
 const vs=c?varieties[c.id]||[]:[]
 const collage=vs.length>=3&&!open?vs.slice(0,3).map(v=>v[0]):null
 const chooseOne=(answer,e)=>{
  if(e.detail>1&&performance.now()-lastTap.current<250)return
  lastTap.current=performance.now();pick(answer)
 }
 const names=['Vegetables','Flowers','Microgreens'].map(n=>[n,choices.filter(x=>section(x)===n)]).filter(([,l])=>l.length)
 const own=c?choices.filter(x=>section(x)===section(c)):[]
 return <main className="walk">
 <header className="walkHeader"><div className="identity"><Mark/><div><b>{FARM}</b><span>{R}{SNAP.sample&&<em className="sampleTag">Sample figures</em>}</span></div></div>
 <button className="exitWalk" onClick={()=>finish(false)}>{setup.status==='done'?'Calendar':step?'Finish later':'Skip setup'} {icon(ArrowRight,{size:16})}</button></header>
 {!review?<section className={'walkCard'+(open?' opened':'')}>
 <div className="walkProgress"><div className="pair">
 <button className="walkBack" onClick={back} disabled={!step&&!editing}>{icon(ChevronLeft,{size:17})}Back</button>
 <span><b>{section(c)}</b> {own.indexOf(c)+1} of {own.length}</span>
 <button className="walkReview" onClick={()=>{edit(false);setReview(true)}}>Review</button>
 </div><div className="sections" aria-label={'Crop '+(step+1)+' of '+total}>{names.map(([n,l])=>{const k=choices.indexOf(l[0]),filled=Math.max(0,Math.min(l.length,step-k+1));return <span key={n} style={{flexGrow:l.length}} title={n}><i style={{width:filled/l.length*100+'%'}}/></span>})}</div></div>
 {!open&&<h1>Would you use {c.u==='stem'?'these':'this'}?</h1>}
 <div className={'walkImage'+(open?' small':'')} key={c.id}>{(collage||[c.photo]).map((key,i)=><Photo id={key} key={key} alt={collage?vs[i][1]:c.n}/>)}</div>
 <div className="walkFacts" aria-live="polite" aria-atomic="true">
 <div className="pair"><h2>{c.n}</h2><b>{tray||c.mix?trayPrice:price(c)}</b></div>
 {tray||c.mix?<strong>Grown to order</strong>:<div className="walkDates">{windows(c).map(([a,b],i)=><strong key={a}>{i?'Returns ':''}{span(a,b)}</strong>)}</div>}
 {!open&&<p>{tray||c.mix?'By the tray, the weeks you choose.':'Up to '+amount(c,c.peak)+' a week'}{vs.length>1&&!hints[c.id]?' · '+vs.length+' varieties':hints[c.id]?' · '+hints[c.id]:''}</p>}
 {open&&<button className="interestedChip" onClick={()=>persist({...setup,picks:{...picks,[c.id]:'later'},status:'picking'})}>{icon(Check,{size:15})} Interested <span>· Undo</span></button>}
 </div>
 {open&&!tray&&<UsualEditor c={c} u={usualOf(setup,c.id)} change={u=>setUsual(c.id,u)}/>}
 <div className="walkDecisions">
 {open?<CTA onClick={()=>advance(null)}>{step===total-1?'Open my calendar':'Next crop'} {icon(ArrowRight)}</CTA>:<>
 <div className="choicePair">{['no','yes'].map(answer=><button key={answer} aria-pressed={picks[c.id]===answer} onClick={e=>chooseOne(answer,e)}>{icon(answer==='yes'?Check:X)}{answer==='yes'?'Interested':'Not for us'}</button>)}</div>
 <button className="later" onClick={e=>chooseOne('later',e)}>Decide later {icon(ChevronRight,{size:16})}</button></>}
 </div></section>:<section className="walkCard walkSummary">
 <div className="pair"><button className="walkBack" onClick={back}>{icon(ChevronLeft,{size:17})} Back</button><span>{Object.keys(picks).length} of {total} seen</span></div>
 <h1>Your choices so far</h1>
 <p>Tap a group to change a choice. Undecided crops stay visible.</p>
 <div className="choiceGroups">{sets.map(([key,label,items])=><div key={key}>
 <button className="groupTitle" aria-expanded={openGroup===key} onClick={()=>group(openGroup===key?'':key)}><b>{label}</b><span className="stack">{items.slice(0,4).map(r=><Photo key={r.id} id={r.photo}/>)}</span><b>{items.length}</b>{icon(ChevronDown,{size:16})}</button>
 {openGroup===key&&<div className="groupRows">{items.length?items.map(r=><button key={r.id} onClick={()=>{remember(step);edit(true);setReview(false);jump(choices.indexOf(r))}}><Thumb c={r}/>{r.n}{icon(Pencil,{size:16})}</button>):<p>No crops here yet.</p>}</div>}
 </div>)}</div>
 <CTA onClick={()=>setReview(false)}>{done?'Open my calendar':'Continue choosing'} {icon(ArrowRight)}</CTA>
 </section>}
 <p className="walkHint">{temporary?'Choices last for this visit. ':''}Nothing is sent until you review and approve it on your calendar.</p>
 </main>
}
function FindCrop({m,show}){
 const [term,write]=state('')
 const normalized=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'')
 const q=normalized(term)
 const tray={n:'Microgreens',id:'tray',photo:SNAP.trays?.photo}
 const options=[...crops,...(SNAP.trays?[tray]:[])].map(c=>{
  const hit=q&&varieties[c.id]?.find(([,name])=>normalized(name+' '+(hints[c.id]||'')).includes(q))
  const match=normalized(c.n+' '+(hints[c.id]||'')+(c===tray?' trays':'')).includes(q)
  return {c,hit,match}
 }).filter(x=>x.hit||x.match)
 return <div className="finder"><label>{icon(Search)}<input type="search" aria-label="Crop or variety" placeholder="Try Mocha, shishito, kale…" value={term} onChange={e=>write(e.target.value)}/></label>
 <div className="matches">{options.map(({c,hit})=><button key={c.id} onClick={()=>m.open(c,hit?.[1]||'')}><Photo id={hit?.[0]||c.photo} cls="thumb"/><span><b>{hit?hit[1]+' · '+c.n:c.n}</b><small>{c===tray?'Grown to order':price(c)+' · '+(m.single?(c.w[m.w]?amount(c,c.w[m.w])+' for '+md(m.w):cue(c,m.w)):seasons(c))}</small></span>{icon(ChevronRight,{size:16})}</button>)}
 {!options.length&&<><p>No matching crop or variety. Try a different name or suggest it to {G}.</p><button className="secondary" onClick={()=>show({type:'idea',initial:term.trim()})}>Suggest a crop {icon(ArrowRight)}</button></>}</div></div>
}
function MonthJump({m}){
 if(m.weeks)return <div className="picker"><p>{seasonLabel} · Weeks beginning Monday</p>{months.map(k=><div key={k}><b>{month(k)}</b>{inMonth(k).map(i=><button key={i} aria-label={md(i)} aria-pressed={i===Math.floor(m.anchor/7)} onClick={()=>m.go('Week',i*7)}>{day(i)}</button>)}</div>)}</div>
 return <><p>{seasonLabel} season · Select a month to see each Monday.</p>
 <div className="jumpGrid">{months.map(k=><button key={k} aria-pressed={m.month===k} onClick={()=>m.go('Month',k*7)}>{monthName(k)}</button>)}</div>
 <button className="secondary" onClick={()=>m.go('Season',m.anchor)}>Show the whole season</button></>
}
function DayPicker({m}){
 const [k,pick]=state(months.indexOf(monthAt(m.anchor)))
 const first=date(months[k]),y=first.getUTCFullYear(),mo=first.getUTCMonth()
 const start=Math.round((Date.UTC(y,mo,1)-mondayDates[0].getTime())/86400000)
 const count=new Date(Date.UTC(y,mo+1,0)).getUTCDate()
 return <div className="dayPicker">
 <div className="pair pager"><button aria-label="Earlier month" disabled={k===0} onClick={()=>pick(k-1)}>{icon(ChevronLeft)}</button><h3>{monthName(months[k])} {y}</h3><button aria-label="Later month" disabled={k===months.length-1} onClick={()=>pick(k+1)}>{icon(ChevronRight)}</button></div>
 <div className="days">{['Mo','Tu','We','Th','Fr','Sa','Su'].map(day=><b key={day}>{day}</b>)}{Array.from({length:count},(_,i)=>{
  const n=start+i
  return <button key={n} style={i===0?{gridColumnStart:1+((n%7)+7)%7}:undefined} disabled={n<0||n>endDay} aria-label={n<0?String(i+1):serviceLabel(n)} aria-pressed={m.anchor===n} onClick={()=>m.go('Day',n)}>{i+1}</button>
 })}</div><p className="fine">Pick the day you need the produce. You’ll see that week’s estimate, and {G} can confirm the date.</p></div>
}
function Category({kind,choose}){
 return <div className="filters" role="group" aria-label="Crop type">{['All',...filters].map((name,i)=><button key={name} aria-pressed={kind===i-1} onClick={()=>choose(i-1)}>{name}</button>)}</div>
}
function Period({mode,anchor,go,show}){
 const i=Math.floor(anchor/7),m=mode==='Week'?monthOf(i):monthAt(anchor),index=months.indexOf(m)
 const title=mode==='Season'?seasonLabel+' harvest calendar':mode==='Month'?monthName(m)+' '+date(m).getUTCFullYear():mode==='Week'?'Week of '+md(i):serviceLabel(anchor)
 function step(k){
  if(mode==='Month')return index+k>=0&&index+k<months.length?months[index+k]*7:-1
  if(mode==='Week')return (i+k)*7
  return anchor+k
 }
 const jump=()=>show({type:mode==='Day'?'date':'jump',go,anchor,month:m,weeks:mode==='Week'})
 return <>
 <div className="timeBar">
 <div className="timeTitle">
 {mode!=='Season'&&<button className="arrow" aria-label={'Previous '+mode.toLowerCase()} disabled={!(step(-1)>=0)} onClick={()=>go(mode,step(-1))}>{icon(ChevronLeft,{size:20})}</button>}
 <h1>{mode==='Season'?title:<button onClick={jump}>{title} {icon(ChevronDown,{size:17})}</button>}</h1>
 {mode!=='Season'&&<button className="arrow" aria-label={'Next '+mode.toLowerCase()} disabled={!(step(1)<=endDay)} onClick={()=>go(mode,step(1))}>{icon(ChevronRight,{size:20})}</button>}
 </div>
 <div className="modes" role="group" aria-label="Time period">{modes.map(v=><button key={v} aria-pressed={mode===v} onClick={()=>v==='Day'?show({type:'date',go,anchor}):go(v,anchor)}>{v==='Day'&&icon(CalendarDays,{size:16})}{v}</button>)}</div>
 </div>
 {mode==='Day'&&<p className="dayMessage">Weekly estimates for {md(i)} – {weekEnd(i)}. Confirm {serviceLabel(anchor)} with {G}.</p>}
 </>
}
function Thumb({c}){
 return <Photo cls={'thumb '+c.id} id={c.photo}/>
}
function Price({c}){
 return <span className="priceUnit">{dollars(c.p)}<span>{c.u==='each'?' each':'/'+c.u}</span></span>
}
function SeasonHome({list,onPick,requests,kind,setKind,hideTray,setup}){
 const sorted=[...list].sort((a,b)=>a.first-b.first||a.n.localeCompare(b.n))
 return <div className="yearSheet">
 <div className="yearHead"><span>Crop</span><span>Harvest weeks</span><span>Peak per week</span><span>Unit price</span></div>
 {sorted.map(c=>{
 const saved=requests.some(q=>q.crop===c.id&&!q.reply&&!derived(q))
 const periods=windows(c)
 return <article className="yearLine" key={c.id}>
 <button className="yearCrop" aria-label={'Open '+c.n+', '+seasons(c)+', peak '+amount(c,c.peak)+' per week, '+price(c)} onClick={()=>onPick(c)}>
 <Thumb c={c}/>
 <span className="cropName"><b>{c.n}</b>{setup.picks[c.id]==='yes'?<small className="usualLine">{usualText(c,setup)}</small>:saved?<small className="pendingNote">In requests</small>:hints[c.id]&&<small>{hints[c.id]}</small>}</span>
 <span className="cropDates">{periods.map(([start,end],i)=><span key={start}>{i>0&&<span className="then">Returns </span>}{span(start,end)}</span>)}</span>
 <span className="cropPeak"><span>Up to </span><strong>{amount(c,c.peak)}</strong><span>/wk</span></span>
 <span className="yearPrice"><Price c={c}/></span>
 {icon(ChevronRight,{size:16,className:'yearArrow'})}
 </button>
 </article>
 })}
 {kind===-1&&!hideTray&&SNAP.trays&&<button className="yearTray" onClick={()=>setKind(2)}><Photo id={SNAP.trays?.photo} cls="thumb"/><b>Microgreens</b><span>Grown to order · {trayPrice}</span>{icon(ChevronRight,{size:17})}</button>}
 </div>
}
// The month's own picture, the same tile on the season and in a crop's months (owner's word Dec 18, 3:31 pm: the graphic month tiles).
const monthPhoto=k=>SNAP.monthPhotos?.[ym(k)]||crops.find(c=>inMonth(k).includes(c.first))?.photo||crops.find(c=>inMonth(k).some(i=>c.w[i]))?.photo||''
function SeasonMonths({go}){
 const photos=months.map(monthPhoto)
 return <nav className="seasonMonths" aria-label="Browse by month">
 {months.map((k,i)=><button key={k} onClick={()=>go('Month',k*7)} aria-label={'View '+monthName(k)+', '+date(k).getUTCFullYear()} title={'View '+monthName(k)}><Photo id={photos[i]}/><span className="monthWord"><b>{month(k)}</b><b>{monthName(k)}</b>{icon(ChevronRight,{size:16})}</span></button>)}
 </nav>
}
function LookAhead({c,d}){
 const change=weeks.find(i=>i>d.to&&c.w[i]!==c.w[d.to])
 if(d.blank||d.missing.length||d.to===c.last||change==null)return null
 const target=c.w[change]?change:next(c,change)
 const text=target==null?'Last planned week: '+md(c.last):!c.w[change]?'Break '+md(change)+' · Back '+md(target):md(target)+' · '+amount(c,c.w[target])
 return <div className="ahead"><span>Next change</span>{target!=null?<button onClick={()=>{d.change(monthOf(target));d.pick([target])}}>{text}{icon(ChevronRight,{size:15})}</button>:<b>{text}</b>}</div>
}
function names(c,mode,m,w){
 if(mode==='Season')return seasons(c)
 if(mode==='Month'){
   const a=available(c,m)
   if(!a.length)return cue(c,inMonth(m).at(-1))
   if(a.length!==inMonth(m).length){
    if(a.length===1)return a[0]===c.first?'Starts '+md(a[0]):a[0]===c.last?'Ends '+md(a[0]):'Only '+md(a[0])
    if(a.at(-1)-a[0]+1!==a.length)return a.length===2?a.map(md).join(' and '):'Break '+inMonth(m).filter(i=>!c.w[i]).map(md).join(', ')
    return a[0]===c.first?'Starts '+md(a[0]):a.at(-1)===c.last?'Ends '+md(a.at(-1)):span(a[0],a.at(-1))
   }
   return hints[c.id]||seasons(c)
 }
 return cue(c,w)
}
function Produce({c,mode,w,m,onPick,selected,activeWeek,hasRequest,highlight,setup}){
 const u=usualOf(setup,c.id),mine=setup.picks[c.id]==='yes',own=mine&&u.amount!=null&&u.amount!==estimate(c)&&inMonths(u,w)
 const short=own&&mode!=='Month'&&c.w[w]>0&&c.w[w]<u.amount
 const monthly=mode==='Month',single=!monthly
 const label=names(c,mode,m,w)
 const off=monthly?!available(c,m).length:single&&!c.w[w]
 const steady=monthly&&inMonth(m).every(j=>c.w[j]===c.w[m])
 return <article data-crop={c.id} className={'entry'+(selected?' picked':'')+(highlight?' matchCrop':'')+(off?' absent':'')+(steady?' steady':'')}>
 <button className="item" aria-label={'Open '+c.n+', '+price(c)+', '+label+(steady&&!off?', '+amount(c,c.w[m])+' every week':'')+(single&&!off?', '+amount(c,c.w[w]):'')+(hasRequest?', saved request':'')} onClick={()=>onPick(c)}>
 <Thumb c={c}/><div className="lineInfo"><b>{c.n}{hasRequest&&icon(Check,{size:16,className:'savedMark'})}</b><span className={single&&!off&&(!c.w[w+1]||!c.w[w-1])?'timely':''}>{label}{monthly&&!steady&&!off?<span className="unitOnce"> · {unit(c,2)} a week</span>:''}</span>{!single&&<span className="per">{price(c)}</span>}{mine&&(own||(u.favs||[]).length>0)&&<small className="usualLine">{usualText(c,setup)}</small>}</div>
 <div className="lineCost">{single&&<strong>{off?'None':own?amount(c,u.amount):trickle(c,w)?trickleWord(c,w):amount(c,c.w[w])}</strong>}{short&&<b className="short">Short · farm expects {c.w[w]}</b>}<span><Price c={c}/></span>{steady&&<span className="mobileAmt">{off?'None planned':<><strong>{amount(c,c.w[m])}</strong> every week</>}</span>}</div>
 </button>
 {steady?<button className="constant" onClick={()=>onPick(c)}>{off?'None planned':<><strong>{amount(c,c.w[m])}</strong> every week</>}</button>:monthly&&<div className="numbers">{inMonth(m).map(j=><button key={j} aria-pressed={selected&&activeWeek===j} disabled={!c.w[j]} aria-label={c.n+', '+md(j)+', '+(c.w[j]?amount(c,c.w[j]):'none')} onClick={()=>onPick(c,m,j)}>
 {!c.w[j]?<span className="dash" aria-hidden="true"/>:trickle(c,j)?<span className="trickle">{trickleWord(c,j)}</span>:<strong>{c.w[j]}</strong>}</button>)}</div>}
 </article>
}
// A first or last pick under a tenth of the crop's peak reads as a word, not as 0.1 lb; its amount stays in the label and in every check.
const edgeOf=(c,j)=>!c.w[j-1]||!c.w[j+1]||j<=c.first+1||j>=c.last-1
const trickle=(c,j)=>c.w[j]>0&&c.w[j]<c.peak/10&&edgeOf(c,j)
const trickleWord=(c,j)=>j-c.first<=c.last-j?'First picks':'Last picks'
const isTurning=(c,w)=>c.w[w]&&(!c.w[w-1]||!c.w[w+1])
function TableHead({mode,m,w,go,anchor}){
 if(mode==='Week')return <div className="tableHead weekStrip"><span className="desktopNote">Choose a service day</span><div className="columnDates">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((day,i)=>{
  const n=7*w+i
  return <button key={day} disabled={n>endDay} aria-label={'Service on '+serviceLabel(n)} onClick={()=>go('Day',n)}><span>{day}</span><b>{dayDate(n).getUTCDate()}</b></button>
 })}</div></div>
 if(mode==='Month')return <div className="tableHead"><span className="desktopNote">Crop &amp; price</span><div className="columnDates">{inMonth(m).map(j=><button key={j} aria-label={'View week of '+md(j)} onClick={()=>go('Week',j*7)}>{md(j)}{icon(ChevronRight,{size:13})}</button>)}</div></div>
 return <div className="tableHead weeklyHead"><span>Crop &amp; timing</span><span>Week of {md(w)}</span></div>
}
function WeeklyList({list,w,row,go}){
 const ready=list.filter(c=>c.w[w])
 const turning=ready.filter(c=>isTurning(c,w))
 const regular=ready.filter(c=>!isTurning(c,w))
 const missing=list.filter(c=>!c.w[w]).sort((a,b)=>(next(a,w)??99)-(next(b,w)??99))
 const following=weeks.find(i=>i>w&&missing.some(c=>c.w[i]))
 return <div className="weeklyList">
 {!!turning.length&&<><h3>First &amp; last picks</h3>{turning.map(row)}</>}
 {!!regular.length&&<><h3>{turning.length?'Also available':'Available this week'}</h3>{regular.map(row)}</>}
 {!ready.length&&<div className="emptyWeek"><h3>No harvest this week</h3>{following!=null?<button className="secondary" onClick={()=>go('Week',following*7)}>Next harvest · {md(following)} {icon(ArrowRight)}</button>:<button className="secondary" onClick={()=>go('Season',w*7)}>See the full season {icon(ArrowRight)}</button>}</div>}
 {!!missing.length&&<details className="notReady" open={ready.length===0}><summary>Not this week ({missing.length}){icon(ChevronDown)}</summary>{missing.map(row)}</details>}
 </div>
}
function CropDetail({c,k,chosen,show,requests,service,close,initialPref,report,decline,setup,setUsual,setPick}){
 const d=useDates(c,k,chosen)
 const u=usualOf(setup,c.id),pref=initialPref||(u.favs||[])[0]||''
 useEffect(()=>report(!d.blank&&d.from===d.to?d.from:null),[d.from,d.to,d.blank])
 d.service=service!=null&&Math.floor(service/7)>=d.from&&Math.floor(service/7)<=d.to?service:null
 const vs=varieties[c.id]||[]
 const keys=[0,1,2].filter(i=>i<vs.length)
 const featured=vs.findIndex(([,name])=>name===pref)
 if(featured>=0&&!keys.includes(featured))keys[1]=featured
const saved=requests.filter(r=>r.crop===c.id&&!r.reply&&!derived(r))
 return <>
 <div className={'cover '+(vs.length>=3?'':'single')}>{vs.length>=3?keys.map(i=><Photo key={i} id={vs[i][0]} alt={vs[i][1]}/>):null}
 <button className="circle" aria-label="Back to crops" onClick={close}>{icon(ArrowLeft)}</button></div>
 <div className="details">
 <div className="cropTitle">{!vs.length&&<Thumb c={c}/>}<div><div className="pair"><h2>{c.n}</h2><b>{price(c)}</b></div>
 <p className="windowNote">{windows(c).map(([a,b],i)=><span key={a}>{i>0?'Returns ':''}{span(a,b)}</span>)}</p></div></div>
 {setup.picks[c.id]==='yes'?<div className="usualTop"><UsualEditor c={c} u={u} change={x=>setUsual(c.id,x)}/></div>:<button className="secondary interestLink" onClick={()=>setPick(c.id,'yes')}>{icon(Check)} I’m interested · set my usual week</button>}
 {saved.length>0&&<button className="savedLink" onClick={()=>show({type:'requests'})}>{icon(Check,{size:16})}{saved.length===1?requestLine(saved[0]):saved.length+' saved requests'}{icon(ChevronRight,{size:16})}</button>}
 {d.service!=null&&!d.blank&&<p className="notice">Service on {serviceLabel(d.service)} · Date to confirm</p>}
  <Dates c={c} d={d}/>
 <h3 className="exceptions">A different amount for some weeks?</h3><p className="fine">Pick the weeks, then Request more, less or Not interested below. {vs.length>1?'Amounts are for all varieties combined.':''}</p>
 <LookAhead {...{c,d}}/><p>{hints[c.id]&&hints[c.id]+'. '}This is an estimate for {R}, not a reservation.</p>
 </div>
 {!d.blank&&<div className="foot"><DemandActions {...{d,c,show,requests,pref,decline}}/></div>}</>
}
function Harvest({show,unread,modal,requests,update,approved,changes,receipts,approve,decisions,decide,setup,openGuide,limited,limit,temporary,setUsual,setPick,dismissHint,undoDerived}){
 const [mode,setMode]=state(inSeason?'Week':'Season'),[anchor,move]=state(august*7)
 const [kind,category]=state(-1),[choice,choose]=state(null)
 const [spot,spotlight]=state(null)
 const homeY=useRef(0),restore=useRef(false)
 const home=mode==='Season'&&kind!==2
 const [activeWeek,report]=state(null)
 const [small,resize]=state(()=>window.innerWidth<1000)
 const detail=useRef(null),trigger=useRef(null)
 const w=Math.min(weeks.length-1,Math.floor(anchor/7)),single=mode==='Week'||mode==='Day',m=single?monthOf(w):monthAt(anchor),service=mode==='Day'?anchor:null
 useEffect(()=>{const check=()=>resize(window.innerWidth<1000);window.addEventListener('resize',check);return()=>window.removeEventListener('resize',check)},[])
 const mobileDetail=(small||home)&&choice!=null
 const close=()=>{choose(null);report(null)}
 const browse=()=>{show(null);close();if(kind===2)setKind(-1)}
 useLayoutEffect(()=>{if(restore.current){window.scrollTo(0,homeY.current);restore.current=false}},[mode])
 useLayoutEffect(()=>{
  if(!mobileDetail){trigger.current?.focus({preventScroll:true});return}
  const escape=e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]'))close()}
  document.addEventListener('keydown',escape)
  document.body.style.overflow='hidden'
  detail.current?.querySelector('.circle')?.focus({preventScroll:true})
  return ()=>{document.body.style.overflow='';document.removeEventListener('keydown',escape)}
 },[mobileDetail])
 const go=(v,n,focusCrop=null)=>{
  if(home&&v!=='Season')homeY.current=window.scrollY
  restore.current=v==='Season'&&!home
  const target=v==='Season'?null:focusCrop||(!home?spot:null)
  spotlight(target)
  setMode(v);move(mode==='Week'&&v==='Month'?Math.floor(n/7)*7:n);show(null)
  if(small||v==='Season')choose(null)
  else if(target)choose({c:target})
  else if(choice&&!home)choose({c:choice.c,pref:choice.pref})
  else choose(null)
  if(!restore.current)window.scrollTo(0,0)
 }
 const setKind=k=>{category(k);choose(null);spotlight(null);homeY.current=0;window.scrollTo(0,0)}
 const onPick=(c,k=null,j=null)=>{trigger.current=document.activeElement;choose({c,k,j,rev:(choice?.rev||0)+1});if(detail.current)detail.current.scrollTop=0}
 const find=e=>{trigger.current=e.currentTarget;show({type:'find',single,w,open:(c,pref)=>{
  show(null)
  const type=c.id==='tray'?2:c.kind==='flower'?1:0
  if(setup.picks[c.id]==='no')limit(false)
  if(type!==kind&&(kind!==-1||type===2))setKind(type)
  if(type!==2){choose({c,pref,rev:(choice?.rev||0)+1});if(!small&&mode!=='Season')requestAnimationFrame(()=>document.querySelector('.entry.picked')?.scrollIntoView({block:'nearest'}))}
 }})}
 const hidden=Object.values(setup.picks).filter(x=>x==='no').length
 const hideTray=limited&&setup.picks.tray==='no'
 // Every view lists crops in the Season's order, by first harvest.
 const listed=crops.filter(c=>(!limited||setup.picks[c.id]!=='no')&&(kind===-1||(c.kind==='flower')===(kind===1))).sort((a,b)=>a.first-b.first||a.n.localeCompare(b.n))
 if(spot)listed.sort((a,b)=>Number(b.id===spot.id)-Number(a.id===spot.id))
 const ready=c=>mode==='Season'||(single?c.w[w]>0:available(c,m).length>0)
 const list=[...listed.filter(ready),...listed.filter(c=>!ready(c))]
 if(single)list.sort((a,b)=>Number(!!isTurning(b,w))-Number(!!isTurning(a,w)))
 const count=listed.filter(ready).length
 const c=choice?.c||list[0]||crops[0]
 const wanted=choice?.k??m
 const chosen=choice?.j??(single&&choice?.k==null?w:null)
 const k=home&&!available(c,wanted).length?monthOf(next(c,wanted-1)??c.last):wanted
 const row=r=><Produce key={r.id} c={r} {...{mode,w,m,onPick,activeWeek}} highlight={spot?.id===r.id&&small} hasRequest={requests.some(q=>q.crop===r.id&&!q.reply&&!derived(q))} selected={r===c&&!small} setup={setup}/>
 const quick=single&&kind!==2
const pending=changes.length
 const usualPending=changes.some(x=>derived(x.after||x.before))
 const chosenCount=choices.filter(x=>setup.picks[x.id]==='yes').length
 const decline=r=>{update([r,...requests.filter(x=>x.id!==r.id)]);show({type:'requests'})}
 return <main className={'harvest '+mode.toLowerCase()+(kind===2?' trays':'')}>
 <a className="skip" href="#produce">Skip to crops</a>
 <div className="mainBody" inert={mobileDetail?true:undefined}>
 <header className="mast pair"><div className="identity"><Mark/><div><b>{FARM}</b><span>{R}{SNAP.sample&&<em className="sampleTag">Sample figures</em>}</span></div></div>
 <div className="pair tools"><button className="find" aria-label="Find a crop or variety" title="Find a crop or variety" onClick={find}>{icon(Search,{size:19})}<span>Find a crop or variety</span></button><button className="req" onClick={()=>show({type:'requests',history:true})}>{icon(Inbox)} Requests{unread&&<span aria-label="1 unread reply">1</span>}</button></div></header>
 <div className="setupLine"><button onClick={openGuide}>{icon(Pencil,{size:15})}{setup.status==='done'?'Edit crop choices':setup.step?'Resume setup':'Choose my crops'}</button>{!!hidden&&<button onClick={()=>{limit(!limited);setKind(-1)}}>{limited?'Show '+hidden+' hidden':'My crops'}</button>}{temporary&&<small>Preferences for this visit only</small>}</div>
 {setup.status==='done'&&!setup.hinted&&Object.values(setup.picks).includes('yes')&&<div className="tapHint" role="status"><span>Tap any crop to change a week, a variety or the months.</span><button aria-label="Dismiss" onClick={dismissHint}>{icon(X,{size:16})}</button></div>}
 <div className="calendarTop">
 {kind!==2?<Period {...{mode,anchor,go,show}}/>:<div className="trayNav"><button onClick={()=>{setKind(-1);go('Season',anchor)}}>{icon(ArrowLeft)} Season</button></div>}
 {home&&<SeasonMonths go={go}/>}
 <div className="pair subNav"><Category kind={kind} choose={setKind}/>
 {home?<span className="context">By first harvest</span>:kind!==2&&<span className="context">{mode==='Month'?'Compare Mondays · select a week':'Estimates for '+R}</span>}</div></div>
 <div className="rows" id="produce">
 {!list.length&&kind!==2&&<button className="restoreList" onClick={()=>limit(false)}>No matches in your list. Show hidden crops</button>}
 {home?<SeasonHome {...{list,go,onPick,requests,kind,setKind,hideTray,setup}}/>:kind===2?<article className="micro"><Photo id={SNAP.trays?.photo} alt="Microgreens"/><h2>Microgreens</h2><strong>Grown to order · {trayPrice}</strong>{mixes.length>0?<div className="mixList">{mixes.map(x=><button key={x.id} onClick={()=>show({type:'usual',id:x.id})}><Photo id={x.photo} cls="thumb"/><span><b>{x.n}</b><small>{setup.picks[x.id]==='yes'?(usualOf(setup,x.id).amount??1)+' '+unit(x,usualOf(setup,x.id).amount??1)+'/wk'+(usualOf(setup,x.id).months?' · '+monthsLine(usualOf(setup,x.id)):' · All season'):'Tap to add'}</small></span>{icon(ChevronRight,{size:16})}</button>)}</div>:<p>Say what you need and when. {G} will confirm the timing and price.</p>}<CTA onClick={()=>show({type:'tray',service})}>{mixes.length?'Something else in trays':'Request trays'}</CTA></article>:!list.length?null:<>
 <TableHead {...{mode,m,w,go,anchor}}/>
 {single?<WeeklyList key={kind+':'+w} {...{list,w,row,go}}/>:list.map((r,i)=><React.Fragment key={r.id}>{i===count&&<h3 className="notweek">Not available in {monthName(m)}</h3>}{row(r)}</React.Fragment>)}</>}
 </div>
 <footer className="end"><button className="secondary" onClick={()=>show({type:'idea'})}>{icon(Plus)} Suggest another crop</button><small>{R} · {seasonLabel} plan · Updated {updatedLabel}{SNAP.sample?' · Sample figures':''}</small></footer>
 {usualPending?<div className="foot readyFoot"><div className="readyLine"><b>{chosenCount} {chosenCount===1?'crop':'crops'} chosen</b><span>Your usual weeks are ready</span></div><CTA onClick={()=>show({type:'requests'})}>Review &amp; send {icon(ArrowRight)}</CTA></div>:pending>0?<div className="foot textFoot pendingFoot"><CTA onClick={()=>show({type:'requests'})}>Review {pending} {pending===1?'change':'changes'} {icon(ArrowRight)}</CTA>{quick&&<button className="draftText" onClick={()=>show({type:'text',service})} aria-label={'Text '+G} title={'Text '+G}>{icon(MessageCircle)}</button>}</div>:quick&&<div className="foot textFoot"><CTA onClick={()=>show({type:'text',service})}>{icon(MessageCircle)} Text {G} <span>for orders or questions</span></CTA></div>}
 </div>
 {home&&mobileDetail&&!small&&<div aria-hidden="true" className="curtain" onClick={close}/>}
 {kind!==2&&!!list.length&&((!small&&!home)||mobileDetail)&&<aside className="detailPane" ref={detail} aria-label={c.n+' detail'} key={[c.id,k,chosen,mode,anchor,choice?.rev].join(':')}><CropDetail {...{c,k,chosen,show,requests,service,close,report,decline,initialPref:choice?.pref,setup,setUsual,setPick}}/></aside>}
 {modal&&<Modal key={modal.type} {...{m:modal,show,t:w,requests,update,approved,changes,receipts,approve,browse,decisions,decide,setup,setUsual,setPick,undoDerived}}/>}
 </main>
}
async function boot(){
 const root=createRoot(document.getElementById('root'))
 try{
  const inline=(window as any).CHEF_SNAPSHOT
  // A restaurant's link is /r/<token>; its snapshot comes from the sync service through this app's Worker (#712).
  // /sample shows the fixture. Anything else names no restaurant and shows nothing of the farm.
  const token=location.pathname.match(/^\/r\/([A-Za-z0-9_-]{16,64})\/?$/)?.[1]
  const src=token?'/api/s/'+token:location.pathname.replace(/\/$/,'')==='/sample'?'/sample/snapshot.json':''
  if(!inline&&!src)throw Object.assign(Error('no link'),{nolink:true})
  ;(window as any).CHEF_LINK=token||'sample'
  const raw=inline||await fetch(src,{cache:'no-store'}).then(r=>{if(r.status===410)throw Object.assign(Error('withdrawn'),{gone:true});if(!r.ok)throw Error(String(r.status));return r.json()})
  init(raw)
  if(!crops.length)throw Error('empty')
  document.title=FARM+' · '+R+' | '+seasonLabel+' harvest calendar'
  root.render(<App/>)
 }catch(e){
  root.render(<div className="loadingKitchen" role="alert"><Mark/> {e?.gone?'This link has been withdrawn. Text the farm for a new one.':e?.nolink?'Open the link the farm sent you to see your harvest calendar.':'The harvest calendar could not be loaded. Try again in a moment.'}</div>)
 }
}
boot()
