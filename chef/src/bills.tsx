// Where a kitchen's invoices go: its own card above the steps, and the one page of whoever pays. The email is the one large thing.
import React, { useEffect, useState, useSyncExternalStore } from 'react'
import { Check, ChevronRight, MessageCircle, Plus, Send } from 'lucide-react'
import { askAt, blank, faceOf, makeBills, MOST } from './where.js'

type Where={emails:string[],business:string,address:{street:string,town:string,state:string,zip:string}}
export type Bills=ReturnType<typeof makeBills>
const Address=({mail}:{mail:string})=>{const cut=mail.lastIndexOf('@');return <>{mail.slice(0,cut)}<wbr/>{mail.slice(cut)}</>}
const Mails=({w}:{w:Where})=><div className={'wMail'+(w.emails.length>1?' many':'')}>{w.emails.map(m=><b key={m}><Address mail={m}/></b>)}</div>
const Place=({w}:{w:Where})=><p><span className="wBit">{w.business}, {w.address.street},</span> <span className="wBit">{w.address.town}, {w.address.state} {w.address.zip}</span></p>

function Form({bills,fresh,other}:{bills:Bills,fresh:boolean,other:React.ReactNode}){
  const {draft,step:asked,busy,error,card}=bills.get() as any
  // Two short steps while nothing is on file. Once another ask stands beside it, the whole of it is shown at once.
  const step=fresh?asked:0
  const w:Where=draft||blank(card.name)
  const type=(more:Partial<Where>)=>bills.type({...w,...more})
  const field=(name:string,label:string,more:any={})=><label className={'wf-'+name}><small>{label}</small><input value={(w.address as any)[name]}
    onChange={e=>type({address:{...w.address,[name]:e.target.value}})} {...more}/></label>
  const first=fresh&&!step
  const title=!fresh?'Where should they go?':step?'What address goes on them?':bills.payer?'Where should invoices for '+card.name+' go?':'Where should your invoices go?'
  return <form className={'wCard editing'+(first?' first':'')} noValidate onSubmit={e=>{e.preventDefault();if(first)bills.next();else bills.send()}}><h2>{title}</h2>
    {!step&&<div className="wMails">{w.emails.map((m,i)=><label key={i}><small>{i?'Another email':'Email'}</small>
      <input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder="name@restaurant.com" value={m}
        onChange={e=>type({emails:w.emails.map((x,j)=>j===i?e.target.value:x)})}/></label>)}
      {!!w.emails[0]&&w.emails.length<MOST&&<button type="button" className="wLink" onClick={()=>type({emails:[...w.emails,'']})}><Plus size={17}/>Add another email</button>}</div>}
    {!first&&<div className="wPlace"><label className="wf-business"><small>Name on the invoice</small><input value={w.business} maxLength={100} onChange={e=>type({business:e.target.value})}/></label>
      {field('street','Street or PO box',{autoComplete:'street-address'})}{field('town','Town')}{field('state','State',{maxLength:2})}{field('zip','ZIP',{inputMode:'numeric',maxLength:10})}</div>}
    {error&&<p className="wBad" role="alert">{error}</p>}
    <div className="wKeys">{fresh?!!step&&<button type="button" className="btn" onClick={bills.back}>Back</button>:<button type="button" className="btn" onClick={bills.cancel}>Cancel</button>}
      <button className="btn main" disabled={busy}>{busy?'Sending…':first?'Next':'Send to the farm'}</button></div>
    {!step&&other}</form>
}

// The link for whoever pays is made when it is sent, and goes out through the phone's own share sheet, or is copied.
function Share({bills,farm,done}:{bills:Bills,farm:string,done:()=>void}){
  const {card,busy,error}=bills.get() as any
  const [link,made]=useState('')
  const [copied,copy]=useState<''|'yes'|'no'>('')
  const phone=!!navigator.share&&matchMedia('(pointer:coarse)').matches
  const words=`Where should ${farm} send invoices for ${card.name}? Please check it here:`
  async function send(){
    const key=link?'':await bills.link()
    const url=link||(key?location.origin+'/i/'+key:'')
    if(!url)return
    made(url)
    if(phone){
      try{
        await navigator.share({text:words+' '+url})
        return done()
      }catch(e:any){
        // Closed without sending, or refused by the browser: the words stay to be copied.
        if(e?.name==='AbortError')return
      }
    }
    try{
      await navigator.clipboard.writeText(words+' '+url)
      copy('yes')
    }catch{
      copy('no')
    }
  }
  return <div className="wShare"><p>Send them this. It shows where invoices go, never your orders or prices.</p>
    <blockquote>{words} {link?<u>{link}</u>:<span>your link</span>}</blockquote>
    {error&&<p className="wBad" role="alert">{error}</p>}
    <button className="btn main wide" disabled={busy} onClick={send}><Send size={18}/>{busy?'Making the link…':copied==='yes'?'Copied. Paste it in a message':link&&!phone?'Copy the link':'Send the link'}</button>
    {copied==='no'&&<p role="status">Press and hold the words above to copy them.</p>}</div>
}

export function BillsCard({bills,farm,Sheet,notes}:{bills:Bills|null,farm:string,Sheet?:any,notes?:()=>void}){
  const at=useSyncExternalStore(bills?bills.watch:()=>()=>{},()=>bills?bills.get():null) as any
  if(!bills||!at?.card)return null
  const card=at.card,sharing=at.sharing,share=bills.share,face=at.saved?'ask':faceOf(card,bills.payer,at.own),now:Where|null=card.now
  const other=!bills.payer&&Sheet&&<button type="button" className="wLink" onClick={()=>share(true)}><Send size={16}/>Someone else pays</button>
  // Once this sheet made the link the card waits for them, however it was closed. Closed before that, what was typed stays.
  const done=()=>bills.put({sharing:false,form:false,step:0,draft:null,own:false,error:''})
  // Escape calls the close the sheet was opened with, so it looks up whether a link was made since.
  // The sheet stands beside the card, never in it: making the link changes the card's face, and the sheet has to stay.
  const sheet=sharing&&Sheet&&<Sheet title="Someone else pays" compact close={()=>bills.get().linked?done():share(false)}><Share bills={bills} farm={farm} done={done}/></Sheet>
  return <>{drawn()}{sheet}</>
  function drawn(){
    const bad=at.error&&!sharing&&<p className="wBad" role="alert">{at.error}</p>
    if(at.form||face==='none')return <Form bills={bills} fresh={!now&&!card.want} other={other}/>
    if(face==='agreed')return <button className="wRow" onClick={bills.edit}><i><Check size={16} strokeWidth={3}/></i>
      <span><small>Invoices go to</small><b><Address mail={now!.emails[0]}/>{now!.emails.length>1&&' and '+(now!.emails.length-1)+' more'}</b></span><ChevronRight size={19}/></button>
    const still=now&&<>Invoices still go to <b>{now.emails.join(', ')}</b></>
    if(face==='sent')return <section className="wCard told"><h2>Sent to the farm</h2><Mails w={card.want}/>
      <p>{now?String(now.emails)===String(card.want.emails)?'The old address stays on your invoices until they say yes.':<>{still} until they say yes.</>:'Your invoices go there once they say yes.'}</p>
      {bad}<div className="wKeys"><button className="btn" onClick={bills.edit}>Change it</button></div></section>
    if(face==='no')return <section className="wCard told"><h2>{!now?'The farm did not use this one':String(now.emails)===String(card.no.emails)?'The farm kept the old address':'The farm kept the old email'}</h2>
      <p>{now?<>{still}.</>:card.no.emails.join(', ')}</p>{bad}
      <div className="wKeys">{notes&&<button className="btn" onClick={notes}><MessageCircle size={18}/>Ask the farm</button>}
        <button className="btn main" disabled={at.busy} onClick={bills.fine}>{now?'That’s fine':'Give another'}</button></div></section>
    if(face==='waits')return <section className="wCard told"><h2>Waiting for whoever pays</h2><p>{now?<>{still}.</>:'They have your link.'}</p>{bad}
      <div className="wKeys"><button className="btn" onClick={bills.mine}>I’ll answer</button><button className="btn" onClick={()=>share(true)}>Send it again</button></div></section>
    return <section className="wCard"><div className="wSay"><h2>{bills.payer?'Do invoices for '+card.name+' go here?':'Do your invoices go here?'}</h2><Mails w={now!}/><Place w={now!}/>{bad}</div>
      <div className="wKeys"><button className="btn" disabled={at.busy||at.saved} onClick={bills.edit}>Change</button>
        <button className={'btn main'+(at.saved?' isSaved':'')} disabled={at.busy} onClick={()=>{if(!at.saved)bills.yes()}}>{at.saved?<><Check size={19} strokeWidth={3}/>Saved</>:'Yes'}</button></div></section>
  }
}

// A kitchen's card is read with its harvest, and again when the chef comes back to the page.
export function kitchenBills(endpoint:string,credentials:RequestCredentials):Bills{
  const bills=makeBills({ask:askAt(endpoint+'/bills',credentials)})
  follow(bills)
  return bills
}
function follow(bills:Bills){
  let last=0
  const look=()=>{
    if(document.hidden||Date.now()-last<20000)return
    last=Date.now()
    bills.read()
  }
  look()
  document.addEventListener('visibilitychange',look)
  window.addEventListener('online',()=>{last=0;look()})
}

// The page whoever pays gets: nothing of the harvest, of orders or of prices.
const mine:{bills?:Bills}={}
export function PayerPage({link,Mark}:{link:string,Mark:any}){
  const bills=mine.bills||=makeBills({ask:askAt('/api/i/'+link+'/bills'),payer:true})
  const at=useSyncExternalStore(bills.watch,bills.get) as any
  useEffect(()=>follow(bills),[])
  const farm=at.card?.farm
  useEffect(()=>{document.title=at.card?'Invoices for '+at.card.name:'Invoices'},[at.card?.name])
  if(at.ended)return <div className="plain" role="status"><Mark/><p>This link has ended. Ask the kitchen for a new one.</p></div>
  if(!at.card)return <div className="plain" role="status"><Mark/><p>{at.failed?'This page could not load.':'Loading…'}</p>{at.failed&&<button className="btn main" onClick={bills.read}>Try again</button>}</div>
  return <div className="payer"><header className="top"><span className="brand"><Mark/><b>{farm}</b></span></header>
    <BillsCard bills={bills} farm={farm}/><p className="foot">This page shows no orders and no amounts.</p></div>
}
