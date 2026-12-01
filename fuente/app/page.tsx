"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowLeftRight,ArrowUpRight,ArrowDownLeft,Banknote,Wallet,CalendarDays,ChevronLeft,ChevronRight,Download,Plus,Check,LockKeyhole,Pencil,PiggyBank} from "lucide-react";
import {bookSchema,bookWithExchange,fromReceipt,type CollectedAmount,replaceItem,dateKey,dayName,fmt,fresh,monday,shift,weekData,type Book,type Exchange,type Receivable,type AccountSide,type Deposit} from "../lib/ledger";
import {Dialog,ExchangeForm,DebtForm,PaymentForm,DepositForm,SetAsideForm} from "./forms";
import {Savings} from "./savings";
import {Accounts, AccountSwitch} from "./accounts";
import {Agenda,BillForm,NoteForm} from "./agenda";
import {billDue,type Note,type Bill,type DueItem} from "../lib/agenda";
import {enabled as noticesOn,sync as syncNotices} from "../lib/notifications";
const sections = {

 exchanges: {label: "Cambios", icon: ArrowLeftRight, title: "Mis cambios", detail: "Cambios de efectivo y USDT, de lunes a domingo.", action: "Nuevo cambio", form: "exchange"},
 debts: {label: "Deudas", icon: Wallet, title: "Mis deudas", detail: "Lleva tus cuentas por pagar y por cobrar.", action: "Nueva deuda", form: "debt"},
 savings: {label: "Ahorros", icon: PiggyBank, title: "Mis ahorros", detail: "Tu fondo para empezar a cambiar con tu propia plata.", action: "Anotar ahorro", form: "deposit"},
 agenda: {label:"Agenda",icon:CalendarDays,title:"Mi agenda",detail:"Tus pagos mensuales, cobros y notas personales.",action:"Nuevo pago",form:"bill"},
} as const;
type Section = keyof typeof sections;
type Modal={type:"exchange",item?:Exchange}|{type:"debt",item?:Receivable}|{type:"payment",item:Receivable}|{type:"deposit",item?:Deposit}|{type:"backup"}|{type:"setAside",collection:CollectedAmount}|{type:"group"}|{type:"note",item?:Note}|{type:"bill",item?:Bill}|null;
import {ChangedBook,readBook,writeBook} from "../lib/storage";
import {Backup} from "./backup";
import type {RestoreCloud} from "./cloud-backup";
import type {Session} from "../lib/vault";
function GroupPayment({book,onSave,busy}:{book:Book,onSave:(b:Book,cents:number)=>Promise<void>,busy:boolean}){
 const pending=book.exchanges.filter(e=>e.gain===null); const [ids,setIds]=useState<string[]>([]),[amount,setAmount]=useState("");
 const rows=pending.filter(r=>ids.includes(r.id)); const total=rows.reduce((s,r)=>s+r.cash,0);const cents=Math.round(Number(amount)*100);
 const shares=rows.map(r=>({id:r.id,value:Math.floor(cents*r.cash/total),fraction:(cents*r.cash/total)%1})).sort((a,b)=>b.fraction-a.fraction);
 const left=cents-shares.reduce((s,p)=>s+p.value,0);shares.forEach((r,i)=>{if(i<left)r.value++});
 return <form onSubmit={async e=>{e.preventDefault();const ref="Pago conjunto · "+fmt(cents)+" USD";await onSave({...book,exchanges:book.exchanges.map(r=>{const share=shares.find(p=>p.id===r.id);return share?{...r,gain:share.value,personal:null,note:[r.note,ref].filter(Boolean).join(" · ").slice(0,200)}:r})},cents)}}>
 <p className="help">Selecciona los cambios pendientes que cubrió tu socio. El pago se reparte en proporción al efectivo de cada uno.</p>
 <label className="field"><span>Pago total (USD)</span><input required type="number" min=".01" step=".01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
 {pending.map(r=><label className="choose" key={r.id}><input type="checkbox" checked={ids.includes(r.id)} onChange={e=>setIds(e.target.checked?[...ids,r.id]:ids.filter(i=>i!==r.id))}/><span>{dayName(r.date)} · {fmt(r.cash)} USD</span><b>{shares.some(s=>s.id===r.id)?fmt(shares.find(s=>s.id===r.id)!.value):"—"}</b></label>)}
 <button className="primary wide" disabled={busy||rows.length<2}>Guardar reparto</button></form>
}
export default function Home({session,onSecurity,onCheckLock,pickBackup,pendingFile,clearFile,restoreCloud}: {
 restoreCloud:RestoreCloud; session:Session|null; onSecurity:()=>void; onCheckLock:()=>void; pickBackup:()=>void; pendingFile:File|null; clearFile:()=>void;
}){
 const [book,setBook]=useState<Book>(fresh),[rev,setRev]=useState(0),[ready,setReady]=useState(false),[offline,setOffline]=useState(false),[err,setErr]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [view,V]=useState<Section>(()=>location.hash==="#agenda"?"agenda":"exchanges"),[selected,setWeek]=useState(()=>monday(dateKey(new Date()))),[modal,M]=useState<Modal>(null),[side,setSide]=useState<AccountSide>("debts");
 const [syncError,setSyncError]=useState("");
 const saving=useRef(false);
 useEffect(()=>{
   const hash=()=>{if(location.hash==="#agenda")V("agenda");};
   window.addEventListener("hashchange",hash);return ()=>window.removeEventListener("hashchange",hash);
 },[]);
 useEffect(()=>{
   if(!ready)return;
   let active=true;
   const sync=()=>{if(noticesOn())void syncNotices(book,rev).then(()=>{if(active)setSyncError("");}).catch(()=>{if(active)setSyncError("Avisos pendientes de sincronizar. Abre la app con internet para actualizar los horarios.");});};
   sync();window.addEventListener("online",sync);
   return ()=>{active=false;window.removeEventListener("online",sync);};
 },[ready,rev,book]);
 useEffect(()=>{if(pendingFile)M({type:"backup"});},[pendingFile]);
 async function refresh(){
  try {
    const current = await readBook(session);
    setBook(current.book);setRev(current.revision);setReady(true);setErr("");
  } catch (error) {
    if(error instanceof ChangedBook){onCheckLock();return;}
    setErr("No se pudo abrir el almacenamiento. Abre la app fuera de la navegación privada y vuelve a intentar.");
  }
 }
 useEffect(()=>{
   void refresh();
   const available=()=>setOffline(true);
   window.addEventListener("offline-ready",available);
   if ("serviceWorker" in navigator) navigator.serviceWorker.ready.then(available).catch(()=>{});
   return ()=>window.removeEventListener("offline-ready",available);
 },[]);
 useEffect(()=>{if(!message)return;const timer=setTimeout(()=>setMessage(""),3500);return()=>clearTimeout(timer)},[message]);
 async function save(next:Book, nextModal:Modal=null, notice="Guardado en este dispositivo"){
  if(saving.current)return;if(!bookSchema.safeParse(next).success){setErr("Revisa los montos, las fechas y los nombres.");return}
  setErr("");saving.current=true;setBusy(true);
  try {
    const revision = await writeBook(next,rev,session);
    setBook(next);setRev(revision);M(nextModal);clearFile();setMessage(nextModal ? "" : notice);
  } catch (error) {
    if(error instanceof ChangedBook){
      await refresh();M(null);clearFile();setErr("La libreta cambió en otra pestaña. Revisa los datos y vuelve a intentar.");
    } else {setErr("No se pudo guardar en este dispositivo. Comprueba el espacio disponible e inténtalo de nuevo.");}
  }finally{setBusy(false);saving.current=false}
 }
 function open(m:Modal){setErr("");clearFile();M(m)}
 function actOnDue(row:DueItem){
   if(row.group==="bills"){
     const bill=book.bills.find(b=>b.id===row.id);
     if(!bill||billDue(bill)!==row.due)return;
     if(confirm("¿Marcar como pagada la cuota de "+bill.title+" del "+dayName(row.due)+"?"))
       void save({...book,bills:replaceItem(book.bills,{...bill,paid:[...bill.paid,{due:row.due,on:dateKey(new Date())}]})});
   }else{
     const item=book[row.group].find(a=>a.id===row.id);
     if(item){setSide(row.group);open({type:"payment",item});}
   }
 }
 const week=weekData(book,selected);
 const incoming=side==="receivables";
 const people=Array.from(new Set(book.receivables.map(entry=>entry.person)));
 function saveAccount(item:Receivable){return save({...book,[side]:replaceItem(book[side],item)})}
 async function savePayment(item:Receivable){
   const payment=item.payments[item.payments.length-1];
   const offer=incoming && item.currency==="USD" && payment.date<=dateKey(new Date());
   await save({...book,[side]:replaceItem(book[side],item)},offer ? {type:"setAside",collection:fromReceipt(item,payment)} : null);
 }
 function saveDeposit(item:Deposit){
   return save({...book,savings:replaceItem(book.savings,item)},null,"Ahorro guardado · "+fmt(item.amount)+" USD");
 }
 async function saveExchange(item:Exchange,debtor:string,collected:boolean){
   try { const offer=collected && item.gain && item.date<=dateKey(new Date())
     ? {type:"setAside" as const,collection:{amount:item.gain,date:item.date,note:"Ganancia de un cambio"}} : null;
     await save(bookWithExchange(book,item,debtor),offer); }
   catch(error){setErr(error instanceof Error ? error.message : "Revisa los datos del cambio.");}
 }
 const editedReceipt=modal?.type==="deposit" ? modal.item?.receipt : undefined;
 const account=editedReceipt && book.receivables.find(a=>a.id===editedReceipt.accountId);
 const payment=account?.payments.find(p=>p.id===editedReceipt?.paymentId);
 const weekText=dayName(selected)+" – "+dayName(shift(selected,6),{day:"numeric",month:"short",year:"numeric"});
 const section = sections[view];
 return <><header><div className="navwrap"><div className="brand"><img className="brand-icon" src="./icono-192.png?v=3" width="38" height="38" alt=""/><span>Cambios <b>Daniel</b></span></div><nav aria-label="Secciones">
   {(Object.keys(sections) as Section[]).map(key => {
     const Icon = sections[key].icon;
     return <button key={key} className={view === key ? "active" : ""} aria-current={view === key ? "page" : undefined} onClick={() => V(key)}>
       <Icon size={16} aria-hidden="true"/>{sections[key].label}
     </button>;
   })}
 </nav><button className="pin-action" disabled={!ready} onClick={onSecurity}><LockKeyhole size={16}/>{session ? "Bloquear" : "Activar PIN"}</button><button className="backup" aria-label="Copia de seguridad" title="Copia de seguridad" disabled={!ready} onClick={()=>open({type:"backup"})}><Download size={16}/><span>Copia de seguridad</span></button></div></header>
 <main><div className="pagehead"><div><h1>{section.title}</h1><p>{section.detail}</p></div>
   <button className="primary" disabled={!ready} onClick={() => open({type: section.form})}><Plus size={18}/>{view==="debts"&&incoming?"Anotar cuenta":section.action}</button>
 </div>
 {err&&!modal&&<div role="alert" className="alert">{err} <button onClick={refresh}>Volver a cargar</button></div>}
 {!ready?<div className="panel empty"><p role="status">{err?"Almacenamiento no disponible":"Abriendo tu libreta…"}</p></div>: view === "agenda" ? <Agenda book={book} revision={rev} syncError={syncError} busy={busy} editNote={item=>open({type:"note",item})} editBill={item=>open({type:"bill",item})} act={actOnDue}/> : view === "savings" ? <Savings deposits={book.savings} onEdit={item => open({type: "deposit", item})}/> : view === "exchanges" ? <><div className="period"><div className="period-label"><CalendarDays size={16}/><strong>{weekText}</strong></div><div className="weeknav"><button className="icon" aria-label="Semana anterior" onClick={()=>setWeek(shift(selected,-7))}><ChevronLeft size={16}/></button><label className="date-picker" title="Elegir otra semana"><CalendarDays size={16}/><input aria-label="Fecha de la semana" type="date" value={selected} onChange={e=>{if(e.target.value)setWeek(monday(e.target.value))}}/></label><button className="icon" aria-label="Semana siguiente" onClick={()=>setWeek(shift(selected,7))}><ChevronRight size={16}/></button><button className="today" onClick={()=>setWeek(monday(dateKey(new Date())))}>Esta semana</button></div></div>
 <section className="metrics"><div className="hero"><div className="hero-info"><span className="hero-label"><span className="glow"/>Ganancia semanal</span><strong>{fmt(week.total)} <small>USD</small></strong><span className="hero-bottom">{week.pending?week.pending+" con ganancia pendiente":"Ganancia por los cambios registrados"}</span></div><div className="chart" aria-label="Ganancias diarias de lunes a domingo">{week.daily.map((n,i)=><div key={i} title={dayName(shift(selected,i),{weekday:"long"})+" · "+fmt(n)+" USD"}><div className="barspace"><i style={{height:(n===0?2:Math.max(5,n/Math.max(1,...week.daily)*74))+"px"}}/></div><small>{["L","M","M","J","V","S","D"][i]}</small></div>)}</div></div>
 <div className="metric"><span className="metricicon"><Banknote size={19}/></span><div><span>Efectivo cambiado</span><strong>{fmt(week.cash)} <small>USD</small></strong></div></div>
 <div className="metric"><span className="metricicon blue"><ArrowLeftRight size={19}/></span><div><span>Cambios registrados</span><strong>{week.rows.length}</strong></div></div></section>
 <section className="panel"><div className="sectionhead"><h2>Movimientos de la semana</h2>{book.exchanges.filter(r=>r.gain===null).length>=2&&<button className="ghost" onClick={()=>open({type:"group"})}>Repartir pago</button>}</div>
 {week.rows.length?<div className="tablewrap"><table><thead><tr><th>Operación</th><th>Fecha</th><th className="num">Efectivo (USD)</th><th className="num">Monto en USDT</th><th className="num">Mi ganancia</th><th><span className="sr">Editar</span></th></tr></thead><tbody>{week.rows.map(r=><tr key={r.id}><td><div className="operation"><span className={"op-icon "+(r.direction==="Efectivo"?"alt":"")}>{r.direction==="USDT"?<ArrowUpRight size={17}/>:<ArrowDownLeft size={17}/>}</span><div><b>Entregué {r.direction==="USDT"?"USDT":"efectivo"}</b><small><span className="mdate">{dayName(r.date)} · </span>Cambio al {String(r.rate).replace(".",",")} %</small></div></div></td><td>{dayName(r.date)}</td><td className="num">{fmt(r.cash)}</td><td className="num">{fmt(r.usdt)}</td><td className="num gain">{r.gain===null?"Pendiente":fmt(r.gain)+" USD"}</td><td><button className="icon edit" aria-label={"Editar cambio del "+dayName(r.date)+" por "+fmt(r.cash)+" USD"} onClick={()=>open({type:"exchange",item:r})}><Pencil size={15}/></button></td></tr>)}</tbody></table></div>:<div className="empty"><ArrowLeftRight/><h3>Sin cambios esta semana</h3><p>Registra una operación o elige otra semana.</p>{book.exchanges.length===0&&<button className="ghost" onClick={()=>open({type:"backup"})}>Traer mi copia anterior</button>}</div>}</section></>:<>
 <AccountSwitch side={side} change={setSide}/>
 <Accounts key={side} side={side} entries={book[side]} savings={book.savings} setAside={collection=>open({type:"setAside",collection})} create={()=>open({type:"debt"})}
   edit={item=>open({type:"debt",item})} pay={item=>open({type:"payment",item})}/>
 </>}

 <footer><LockKeyhole size={13}/> Guardado en este dispositivo{offline?" · Disponible sin internet":""}</footer></main>
 {modal&&<Dialog key={modal.type} title={modal.type==="setAside"?"Apartar al cobrar":modal.type==="note"?(modal.item?"Editar nota":"Nueva nota"):modal.type==="bill"?(modal.item?"Editar pago mensual":"Nuevo pago mensual"):modal.type==="exchange"?(modal.item?"Editar cambio":"Nuevo cambio"):modal.type==="debt"?(incoming?(modal.item?"Editar cuenta":"Anotar cuenta"):(modal.item?"Editar deuda":"Nueva deuda")):modal.type==="deposit"?(modal.item?"Editar ahorro":"Anotar ahorro"):modal.type==="payment"?(incoming?"Registrar cobro":"Registrar abono"):modal.type==="group"?"Repartir pago conjunto":"Copia de seguridad"} onClose={()=>{if(!busy){M(null);clearFile();}}}>{err&&<p role="alert" className="alert">{err}</p>}
 {modal.type==="note"&&<NoteForm item={modal.item} busy={busy} save={item=>save({...book,notes:replaceItem(book.notes,item)})} remove={()=>save({...book,notes:book.notes.filter(n=>n.id!==modal.item?.id)})}/>}
 {modal.type==="bill"&&<BillForm item={modal.item} busy={busy} save={item=>save({...book,bills:replaceItem(book.bills,item)})} remove={()=>save({...book,bills:book.bills.filter(b=>b.id!==modal.item?.id)})}/>}
 {modal.type==="exchange"&&<ExchangeForm item={modal.item} busy={busy} linked={modal.item && book.receivables.find(row=>row.exchangeId===modal.item?.id)} people={people} save={saveExchange}/>}
 {modal.type==="debt"&&<DebtForm item={modal.item} busy={busy} side={side} save={saveAccount}/>}
 {modal.type==="payment"&&<PaymentForm debt={modal.item} busy={busy} side={side} save={savePayment}/>}
 {modal.type==="setAside"&&<SetAsideForm collection={modal.collection} busy={busy} save={saveDeposit} skip={()=>M(null)}/>}
 {modal.type==="deposit"&&<DepositForm item={modal.item} busy={busy} collection={account && payment ? fromReceipt(account,payment) : undefined} save={saveDeposit}/>}
 {modal.type==="group"&&<GroupPayment book={book} busy={busy} onSave={(next,amount)=>save(next, amount>0 ? {type:"setAside",collection:{amount,date:dateKey(new Date()),note:"Pago conjunto del socio"}} : null)}/>}
 {modal.type==="backup"&&<Backup book={book} revision={rev} restoreCloud={restoreCloud} session={session} file={pendingFile} pick={pickBackup} busy={busy} save={save}/> }
 </Dialog>}
 {message&&<div className="toast" role="status"><Check size={16}/>{message}</div>}</>
}
