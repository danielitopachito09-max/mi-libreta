"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowLeftRight,ArrowUpRight,ArrowDownLeft,Banknote,Wallet,CalendarDays,ChevronLeft,ChevronRight,ChevronDown,Download,Upload,Plus,Check,LockKeyhole,Pencil,ReceiptText,ArrowRight,PiggyBank} from "lucide-react";
import {bookSchema,curr,dateKey,dayName,fmt,fresh,monday,outstanding,shift,weekData,type Book,type Exchange,type Debt,type Deposit} from "../lib/ledger";
import {Dialog,ExchangeForm,DebtForm,PaymentForm,DepositForm} from "./forms";
import {Savings} from "./savings";
const sections = {
 exchanges: {label: "Cambios", icon: ArrowLeftRight, title: "Mis cambios", detail: "Cambios de efectivo y USDT, de lunes a domingo.", action: "Nuevo cambio", form: "exchange"},
 debts: {label: "Deudas", icon: Wallet, title: "Mis deudas", detail: "A quién le debes, cuánto has abonado y cuánto queda.", action: "Nueva deuda", form: "debt"},
 savings: {label: "Ahorros", icon: PiggyBank, title: "Mis ahorros", detail: "Tu fondo para empezar a cambiar con tu propia plata.", action: "Anotar ahorro", form: "deposit"},
} as const;
type Section = keyof typeof sections;
type Modal={type:"exchange",item?:Exchange}|{type:"debt",item?:Debt}|{type:"payment",item:Debt}|{type:"deposit",item?:Deposit}|{type:"backup"}|{type:"group"}|null;
import {ChangedBook,readBook,writeBook} from "../lib/storage";
function saveFile(data:Book){const url=URL.createObjectURL(new Blob([JSON.stringify({format:"mi-libreta/2",book:data},null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="Cambios-Daniel-"+dateKey(new Date())+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),800);}
function replaceItem<T extends {id:string}>(list:T[],item:T){return list.some(r=>r.id===item.id)?list.map(r=>r.id===item.id?item:r):[...list,item]}
function GroupPayment({book,onSave,busy}:{book:Book,onSave:(b:Book)=>Promise<void>,busy:boolean}){
 const pending=book.exchanges.filter(e=>e.gain===null); const [ids,setIds]=useState<string[]>([]),[amount,setAmount]=useState("");
 const rows=pending.filter(r=>ids.includes(r.id)); const total=rows.reduce((s,r)=>s+r.cash,0);const cents=Math.round(Number(amount)*100);
 const shares=rows.map(r=>({id:r.id,value:Math.floor(cents*r.cash/total),fraction:(cents*r.cash/total)%1})).sort((a,b)=>b.fraction-a.fraction);
 const left=cents-shares.reduce((s,p)=>s+p.value,0);shares.forEach((r,i)=>{if(i<left)r.value++});
 return <form onSubmit={async e=>{e.preventDefault();const ref="Pago conjunto · "+fmt(cents)+" USD";await onSave({...book,exchanges:book.exchanges.map(r=>{const share=shares.find(p=>p.id===r.id);return share?{...r,gain:share.value,personal:null,note:[r.note,ref].filter(Boolean).join(" · ").slice(0,200)}:r})})}}>
 <p className="help">Selecciona los cambios pendientes que cubrió tu socio. El pago se reparte en proporción al efectivo de cada uno.</p>
 <label className="field"><span>Pago total (USD)</span><input required type="number" min=".01" step=".01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
 {pending.map(r=><label className="choose" key={r.id}><input type="checkbox" checked={ids.includes(r.id)} onChange={e=>setIds(e.target.checked?[...ids,r.id]:ids.filter(i=>i!==r.id))}/><span>{dayName(r.date)} · {fmt(r.cash)} USD</span><b>{shares.some(s=>s.id===r.id)?fmt(shares.find(s=>s.id===r.id)!.value):"—"}</b></label>)}
 <button className="primary wide" disabled={busy||rows.length<2}>Guardar reparto</button></form>
}
export default function Home(){
 const [book,setBook]=useState<Book>(fresh),[rev,setRev]=useState(0),[ready,setReady]=useState(false),[offline,setOffline]=useState(false),[err,setErr]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [view,V]=useState<Section>("exchanges"),[selected,setWeek]=useState(()=>monday(dateKey(new Date()))),[modal,M]=useState<Modal>(null),[filter,F]=useState("Pendientes"),[expanded,expand]=useState(""),[restore,R]=useState<Book|null>(null);
 const saving=useRef(false),file=useRef<HTMLInputElement>(null);
 async function refresh(){
  try {
    const current = await readBook();
    setBook(current.book);setRev(current.revision);setReady(true);setErr("");
  } catch {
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
 async function save(next:Book){
  if(saving.current)return;if(!bookSchema.safeParse(next).success){setErr("Revisa los montos, las fechas y los nombres.");return}
  setErr("");saving.current=true;setBusy(true);
  try {
    const revision = await writeBook(next,rev);
    setBook(next);setRev(revision);M(null);R(null);setMessage("Guardado en este dispositivo");
  } catch (error) {
    if(error instanceof ChangedBook){
      await refresh();M(null);R(null);setErr("La libreta cambió en otra pestaña. Revisa los datos y vuelve a intentar.");
    } else {setErr("No se pudo guardar en este dispositivo. Comprueba el espacio disponible e inténtalo de nuevo.");}
  }finally{setBusy(false);saving.current=false}
 }
 function open(m:Modal){setErr("");R(null);M(m)}
 const week=weekData(book,selected),debts=book.debts.filter(d=>filter==="Todas"||(filter==="Pendientes"?outstanding(d)>0:outstanding(d)===0)).slice().reverse(),openDebts=book.debts.filter(d=>outstanding(d)>0);
 const debtTotals=curr.map(currency=>({currency,amount:openDebts.filter(d=>d.currency===currency).reduce((s,d)=>s+outstanding(d),0)})).filter(x=>x.amount>0);
 const weekText=dayName(selected)+" – "+dayName(shift(selected,6),{day:"numeric",month:"short",year:"numeric"});
 const section = sections[view];
 return <><header><div className="navwrap"><div className="brand"><img className="brand-icon" src="./icono-192.png?v=3" width="38" height="38" alt=""/><span>Cambios <b>Daniel</b></span></div><nav aria-label="Secciones">
   {(Object.keys(sections) as Section[]).map(key => {
     const Icon = sections[key].icon;
     return <button key={key} className={view === key ? "active" : ""} aria-current={view === key ? "page" : undefined} onClick={() => V(key)}>
       <Icon size={16} aria-hidden="true"/>{sections[key].label}
     </button>;
   })}
 </nav><button className="backup" aria-label="Copia de seguridad" title="Copia de seguridad" disabled={!ready} onClick={()=>open({type:"backup"})}><Download size={16}/><span>Copia de seguridad</span></button></div></header>
 <main><div className="pagehead"><div><h1>{section.title}</h1><p>{section.detail}</p></div>
   <button className="primary" disabled={!ready} onClick={() => open({type: section.form})}><Plus size={18}/>{section.action}</button>
 </div>
 {err&&!modal&&<div role="alert" className="alert">{err} <button onClick={refresh}>Volver a cargar</button></div>}
 {!ready?<div className="panel empty"><p role="status">{err?"Almacenamiento no disponible":"Abriendo tu libreta…"}</p></div>: view === "savings" ? <Savings deposits={book.savings} onEdit={item => open({type: "deposit", item})}/> : view === "exchanges" ? <><div className="period"><div className="period-label"><CalendarDays size={16}/><strong>{weekText}</strong></div><div className="weeknav"><button className="icon" aria-label="Semana anterior" onClick={()=>setWeek(shift(selected,-7))}><ChevronLeft size={16}/></button><label className="date-picker" title="Elegir otra semana"><CalendarDays size={16}/><input aria-label="Fecha de la semana" type="date" value={selected} onChange={e=>{if(e.target.value)setWeek(monday(e.target.value))}}/></label><button className="icon" aria-label="Semana siguiente" onClick={()=>setWeek(shift(selected,7))}><ChevronRight size={16}/></button><button className="today" onClick={()=>setWeek(monday(dateKey(new Date())))}>Esta semana</button></div></div>
 <section className="metrics"><div className="hero"><div className="hero-info"><span className="hero-label"><span className="glow"/>Ganancia semanal</span><strong>{fmt(week.total)} <small>USD</small></strong><span className="hero-bottom">{week.pending?week.pending+" con ganancia pendiente":"Ganancia por los cambios registrados"}</span></div><div className="chart" aria-label="Ganancias diarias de lunes a domingo">{week.daily.map((n,i)=><div key={i} title={dayName(shift(selected,i),{weekday:"long"})+" · "+fmt(n)+" USD"}><div className="barspace"><i style={{height:(n===0?2:Math.max(5,n/Math.max(1,...week.daily)*74))+"px"}}/></div><small>{["L","M","M","J","V","S","D"][i]}</small></div>)}</div></div>
 <div className="metric"><span className="metricicon"><Banknote size={19}/></span><div><span>Efectivo cambiado</span><strong>{fmt(week.cash)} <small>USD</small></strong></div></div>
 <div className="metric"><span className="metricicon blue"><ArrowLeftRight size={19}/></span><div><span>Cambios registrados</span><strong>{week.rows.length}</strong></div></div></section>
 <section className="panel"><div className="sectionhead"><h2>Movimientos de la semana</h2>{book.exchanges.filter(r=>r.gain===null).length>=2&&<button className="ghost" onClick={()=>open({type:"group"})}>Repartir pago</button>}</div>
 {week.rows.length?<div className="tablewrap"><table><thead><tr><th>Operación</th><th>Fecha</th><th className="num">Efectivo (USD)</th><th className="num">Monto en USDT</th><th className="num">Mi ganancia</th><th><span className="sr">Editar</span></th></tr></thead><tbody>{week.rows.map(r=><tr key={r.id}><td><div className="operation"><span className={"op-icon "+(r.direction==="Efectivo"?"alt":"")}>{r.direction==="USDT"?<ArrowUpRight size={17}/>:<ArrowDownLeft size={17}/>}</span><div><b>Entregué {r.direction==="USDT"?"USDT":"efectivo"}</b><small><span className="mdate">{dayName(r.date)} · </span>Cambio al {String(r.rate).replace(".",",")} %</small></div></div></td><td>{dayName(r.date)}</td><td className="num">{fmt(r.cash)}</td><td className="num">{fmt(r.usdt)}</td><td className="num gain">{r.gain===null?"Pendiente":fmt(r.gain)+" USD"}</td><td><button className="icon edit" aria-label={"Editar cambio del "+dayName(r.date)+" por "+fmt(r.cash)+" USD"} onClick={()=>open({type:"exchange",item:r})}><Pencil size={15}/></button></td></tr>)}</tbody></table></div>:<div className="empty"><ArrowLeftRight/><h3>Sin cambios esta semana</h3><p>Registra una operación o elige otra semana.</p>{book.exchanges.length===0&&<button className="ghost" onClick={()=>open({type:"backup"})}>Traer mi copia anterior</button>}</div>}</section></>:<>
 <div className="debt-top"><div className="debtmetric"><span className="hero-label"><span className="glow"/>Saldo pendiente</span>{debtTotals.length?debtTotals.map(x=><strong key={x.currency}>{fmt(x.amount)} <small>{x.currency}</small></strong>):<strong>0,00</strong>}</div><div className="debtcount"><Wallet/><span>Deudas pendientes</span><b>{openDebts.length}</b></div></div>
 <section className="panel"><div className="sectionhead"><h2>Cuentas por pagar</h2><select className="filter" value={filter} onChange={e=>F(e.target.value)}>{["Pendientes","Pagadas","Todas"].map(x=><option key={x}>{x}</option>)}</select></div>
 {!debts.length?<div className="empty"><span className="empty-icon"><ReceiptText size={26}/></span><h3>{filter==="Pagadas"?"Aún no hay deudas pagadas":"No hay deudas en esta lista"}</h3>{filter!=="Pagadas"&&<button className="ghost" onClick={()=>open({type:"debt"})}>Anotar una deuda <ArrowRight size={15}/></button>}</div>:debts.map(d=>{const bal=outstanding(d);return <article key={d.id} className="debtrow"><div className="debtline"><div className="operation"><span className="op-icon creditor">{d.person.slice(0,1).toUpperCase()}</span><div><b>{d.person}</b><small>{d.note||dayName(d.date)}</small></div></div><div className="debt-actions"><strong>{fmt(bal)} {d.currency}</strong>{bal>0?<button className="ghost" onClick={()=>open({type:"payment",item:d})}>Abonar</button>:<span className="pill">Pagada</span>}<button className="icon" aria-label={"Editar deuda de "+d.person} onClick={()=>open({type:"debt",item:d})}><Pencil size={15}/></button></div></div><button className="textlink" onClick={()=>expand(expanded===d.id?"":d.id)}>Detalle y abonos ({d.payments.length}) <ChevronDown size={14}/></button>{expanded===d.id&&<div className="history"><p>{dayName(d.date)} · Deuda original <b>{fmt(d.amount)} {d.currency}</b></p>{d.payments.map(p=><p key={p.id}>{dayName(p.date)} · Abono <b>{fmt(p.amount)} {d.currency}</b></p>)}</div>}</article>})}</section></>}
 <footer><LockKeyhole size={13}/> Guardado en este dispositivo{offline?" · Disponible sin internet":""}</footer></main>
 {modal&&<Dialog title={modal.type==="exchange"?(modal.item?"Editar cambio":"Nuevo cambio"):modal.type==="debt"?(modal.item?"Editar deuda":"Nueva deuda"):modal.type==="deposit"?(modal.item?"Editar ahorro":"Anotar ahorro"):modal.type==="payment"?"Registrar abono":modal.type==="group"?"Repartir pago conjunto":"Copia de seguridad"} onClose={()=>{if(!busy)M(null)}}>{err&&<p role="alert" className="alert">{err}</p>}
 {modal.type==="exchange"&&<ExchangeForm item={modal.item} busy={busy} save={async e=>{await save({...book,exchanges:replaceItem(book.exchanges,e)})}}/>}
 {modal.type==="debt"&&<DebtForm item={modal.item} busy={busy} save={async d=>{await save({...book,debts:replaceItem(book.debts,d)})}}/>}
 {modal.type==="payment"&&<PaymentForm debt={modal.item} busy={busy} save={async d=>{await save({...book,debts:replaceItem(book.debts,d)})}}/>}
 {modal.type==="deposit"&&<DepositForm item={modal.item} busy={busy} save={deposit => save({...book, savings: replaceItem(book.savings, deposit)})}/>}
 {modal.type==="group"&&<GroupPayment book={book} busy={busy} onSave={save}/>}
 {modal.type==="backup"&&<><p className="help">Guarda una copia en Archivos antes de cambiar de teléfono o borrar los datos del navegador. Puedes abrir aquí la copia de tu libreta anterior.</p><button className="primary wide" onClick={()=>saveFile(book)}><Download size={17}/>Descargar copia</button><button className="ghost wide" onClick={()=>file.current?.click()}><Upload size={17}/>Abrir una copia guardada</button><input hidden ref={file} type="file" accept=".json,application/json" onChange={async e=>{const f=e.target.files?.[0];e.target.value="";if(!f)return;try{const backup=JSON.parse(await f.text());if(!["mi-libreta/1","mi-libreta/2"].includes(backup.format) || (backup.format==="mi-libreta/2" && !Array.isArray(backup.book?.savings)))throw Error();R(bookSchema.parse(backup.book));setErr("")}catch{setErr("Elige una copia JSON descargada desde esta libreta.");R(null)}}}/>{restore&&<div className="restore"><p>Esta copia tiene {restore.exchanges.length} cambios, {restore.debts.length} deudas y {restore.savings.length} aportes de ahorro. Al restaurarla, reemplazará los datos actuales.</p><button disabled={busy} className="ghost" onClick={()=>save(restore)}>Confirmar restauración</button></div>}</>}
 </Dialog>}
 {message&&<div className="toast" role="status"><Check size={16}/>{message}</div>}</>
}
