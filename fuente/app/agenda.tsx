import {useEffect,useState} from "react";
import {Bell,CalendarDays,NotebookPen,Plus,Pencil} from "lucide-react";
import {curr,dateKey,dayName,type Book} from "../lib/ledger";
import {agendaItems,type Bill,type Note,type DueItem} from "../lib/agenda";
import {enable,disable,enabled,possible,prepare,testPush} from "../lib/notifications";
export function BillForm({item,save,remove,busy}:{item?:Bill;save:(b:Bill)=>void;remove:()=>void;busy:boolean}){
 const locked=!!item?.paid.length;
 const [title,T]=useState(item?.title??""),[first,D]=useState(item?.firstDue??dateKey(new Date())),[time,H]=useState(item?.time??"09:00"),[lead,L]=useState<0|1>(item?.lead??1),[amount,A]=useState(item?.amount?String(item.amount/100):""),[currency,C]=useState<Bill["currency"]>(item?.currency??"USD");
 return <form onSubmit={e=>{e.preventDefault();save({id:item?.id??crypto.randomUUID(),title:title.trim(),firstDue:first,time,lead,currency,amount:amount?Math.round(Number(amount)*100):null,paid:item?.paid??[]});}}>
 <label className="field"><span>¿Qué pagas cada mes?</span><input autoFocus required maxLength={200} placeholder="Por ejemplo, Spotify" value={title} onChange={e=>T(e.target.value)}/></label>
 <label className="field"><span>Primer vencimiento</span><input required type="date" disabled={locked} value={first} onChange={e=>D(e.target.value)}/></label>
 <div className="form-grid"><label className="field"><span>Monto (opcional)</span><input type="number" step="0.01" min="0.01" max="10000000000" inputMode="decimal" value={amount} onChange={e=>A(e.target.value)}/></label>
 <label className="field"><span>Moneda</span><select value={currency} onChange={e=>C(e.target.value as Bill["currency"])}>{curr.map(c=><option key={c}>{c}</option>)}</select></label></div>
 <div className="form-grid"><label className="field"><span>Avisarme</span><select value={lead} onChange={e=>L(Number(e.target.value) as 0|1)}><option value="1">El día anterior</option><option value="0">El mismo día</option></select></label>
 <label className="field"><span>Hora del aviso</span><input type="time" required value={time} onChange={e=>H(e.target.value)}/></label></div>
 {locked&&<details><summary>Pagos registrados ({item!.paid.length})</summary>{item!.paid.slice().reverse().map(p=><p key={p.due}>Cuota del {dayName(p.due,{dateStyle:"long"})} · Pagada el {dayName(p.on)}</p>)}</details>}
 <button className="primary wide" disabled={busy||!title.trim()}>Guardar pago mensual</button>
 {item&&<button className="ghost wide" type="button" disabled={busy} onClick={()=>{if(confirm("¿Eliminar este pago mensual, su historial y sus próximos avisos?"))remove();}}>Eliminar pago mensual</button>}</form>;
}
export function NoteForm({item,save,remove,busy}:{item?:Note;save:(n:Note)=>void;remove:()=>void;busy:boolean}){
 const [title,T]=useState(item?.title??""),[body,B]=useState(item?.body??"");
 return <form onSubmit={e=>{e.preventDefault();save({id:item?.id??crypto.randomUUID(),title:title.trim(),body:body.trim()});}}>
 <label className="field"><span>Título</span><input autoFocus required maxLength={200} value={title} onChange={e=>T(e.target.value)} placeholder="Por ejemplo, correo de trabajo"/></label>
 <label className="field"><span>Nota</span><textarea rows={5} required maxLength={5000} value={body} onChange={e=>B(e.target.value)}/></label>
 <button className="primary wide" disabled={busy||!title.trim()||!body.trim()}>Guardar nota</button>
 {item&&<button className="ghost wide" type="button" disabled={busy} onClick={()=>{if(confirm("¿Eliminar esta nota?"))remove();}}>Eliminar nota</button>}</form>;
}
export function Agenda({book,revision,editNote,editBill,act,busy,syncError}:{book:Book;revision:number;editNote:(v?:Note)=>void;editBill:(v:Bill)=>void;act:(r:DueItem)=>void;busy:boolean;syncError:string}){
 const [query,Q]=useState(""),[sending,S]=useState(false),[status,U]=useState(""),[on,O]=useState(enabled);
 const [registration,R]=useState<ServiceWorkerRegistration|null>(null),[preparing,P]=useState(true);
 useEffect(()=>{
   let active=true;
   if(possible())prepare().then(r=>{if(active)R(r);}).catch(e=>{if(active)U(e.message);}).finally(()=>{if(active)P(false);});
   else P(false);
   const refresh=()=>O(enabled());
   window.addEventListener("avisos-configurados",refresh);
   return ()=>{active=false;window.removeEventListener("avisos-configurados",refresh);};
 },[]);
 const rows=agendaItems(book),today=dateKey(new Date()),q=query.trim().toLocaleLowerCase("es");
 const notes=book.notes.filter(n=>(n.title+" "+n.body).toLocaleLowerCase("es").includes(q)).slice().reverse();
 async function action(which:"test"|"on"|"off"){
   S(true);U("");try{
     if(which==="test"){await testPush();U("Prueba solicitada. Sal a la pantalla de inicio y espera unos segundos.");}
     else if(which==="on"){
       if(!registration){R(await prepare());U("Ya está listo. Toca Activar avisos.");return;}
       await enable(registration,book,revision);O(true);U("Avisos activados en este dispositivo.");}
     else{await disable();O(false);U("Avisos desactivados en este dispositivo.");}
   }catch(e){U(e instanceof Error?e.message:"Revisa la conexión y vuelve a intentar.");}finally{S(false);}
 }
 return <>
 <section className="panel agenda-panel"><div className="sectionhead"><h2><CalendarDays size={19}/> Pagos y cobros pendientes</h2></div>
 {!rows.length&&<p className="agenda-empty">Añade un pago mensual o ponle fecha de vencimiento a una cuenta en Deudas.</p>}
 {rows.map(r=><article className="agenda-row" key={r.group+r.id}><div><small>{r.due<today?"Vencido · ":r.due===today?"Hoy · ":""}{dayName(r.due,{day:"numeric",month:"long",year:"numeric"})}</small><b>{r.title}</b><span>{r.detail}</span></div>
 <div className="agenda-actions"><button className="ghost" disabled={busy} onClick={()=>act(r)}>{r.group==="bills"?"Ya pagué":r.group==="debts"?"Abonar":"Registrar cobro"}</button>{r.group==="bills"&&<button className="icon" aria-label={"Editar "+r.title} onClick={()=>editBill(book.bills.find(b=>b.id===r.id)!)}><Pencil size={16}/></button>}</div></article>)}</section>
 <section className="panel agenda-panel"><div className="sectionhead"><h2><NotebookPen size={19}/> Mis notas</h2><button className="ghost" onClick={()=>editNote()}><Plus size={15}/>Nueva nota</button></div>
 {book.notes.length>0&&<label className="field agenda-search"><span>Buscar en mis notas</span><input type="search" value={query} onChange={e=>Q(e.target.value)}/></label>}
 {notes.length?notes.map(n=><button key={n.id} className="agenda-note" onClick={()=>editNote(n)}><span><b>{n.title}</b><small>{n.body}</small></span><Pencil size={16}/></button>):<p className="agenda-empty">{q?"No hay notas que coincidan.":"Aquí puedes guardar correos, direcciones o apuntes personales."}</p>}</section>
 <section className="panel agenda-panel"><div className="sectionhead"><h2><Bell size={19}/> Avisos en mi teléfono</h2></div>
 <div className="agenda-notify"><p>En la pantalla bloqueada solo verás «Tienes un pendiente en Cambios Daniel».</p>
 {possible()?<div className="agenda-actions">{on&&<button className="primary" disabled={sending} onClick={()=>action("test")}>Probar aviso</button>}<button className="ghost" disabled={sending||(!on&&preparing)} onClick={()=>action(on?"off":"on")}>{(!on&&preparing)?"Preparando avisos…":sending?"Un momento…":on?"Desactivar avisos":"Activar avisos"}</button></div>:<p>En iPhone, abre la app desde su icono en la pantalla de inicio para activar los avisos.</p>}
 {(status||syncError)&&<p role="status">{status||syncError}</p>}</div></section></>;
}
