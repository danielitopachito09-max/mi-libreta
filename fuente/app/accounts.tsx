import {useState} from "react";
import {ArrowDownLeft, ArrowUpRight, ChevronDown, Pencil, ReceiptText, Wallet} from "lucide-react";
import {curr, dateKey, dayName, fmt, outstanding, receiptKey, fromReceipt, type CollectedAmount, type Deposit, type AccountSide, type Receivable} from "../lib/ledger";

export function AccountSwitch({side, change}:{side:AccountSide; change:(side:AccountSide)=>void}) {
 return <div className="account-switch" role="group" aria-label="Tipo de cuenta">
   <button aria-pressed={side==="debts"} onClick={()=>change("debts")}><ArrowUpRight size={16}/>Yo debo</button>
   <button aria-pressed={side==="receivables"} onClick={()=>change("receivables")}><ArrowDownLeft size={16}/>Me deben</button>
 </div>;
}
export function Accounts({side, entries, edit, pay, create, savings, setAside}:{
 side: AccountSide; entries: Receivable[]; edit:(item:Receivable)=>void; pay:(item:Receivable)=>void; create:()=>void;
 savings:Deposit[]; setAside:(collection:CollectedAmount)=>void;
}) {
 const incoming = side==="receivables";
 const today = dateKey(new Date());
 const savedByReceipt = new Map(savings.flatMap(d=>d.receipt ? [[receiptKey(d.receipt),d.amount] as const] : []));
 const [filter,setFilter]=useState(incoming ? "all" : "open"), [expanded,setExpanded]=useState("");
 const pending=entries.filter(entry=>outstanding(entry)>0);
 const totals=curr.map(currency=>({currency,amount:pending.filter(e=>e.currency===currency)
   .reduce((sum,e)=>sum+outstanding(e),0)})).filter(total=>total.amount>0);
 const visible=entries.filter(e=>filter==="all" || (filter==="open") === (outstanding(e)>0)).slice().reverse();
 return <>
   <div className="debt-top">
     <div className="debtmetric"><span className="hero-label"><span className="glow"/>{incoming?"Pendiente por cobrar":"Pendiente por pagar"}</span>
       {totals.length ? totals.map(x=><strong key={x.currency}>{fmt(x.amount)} <small>{x.currency}</small></strong>) : <strong>0,00</strong>}
     </div>
     <div className="debtcount"><Wallet/><span>Cuentas pendientes</span><b>{pending.length}</b></div>
   </div>
   <section className="panel"><div className="sectionhead"><h2>{incoming?"Cuentas por cobrar":"Cuentas por pagar"}</h2>
     <select className="filter" aria-label="Estado de las cuentas" value={filter} onChange={e=>setFilter(e.target.value)}>
       <option value="open">Pendientes</option><option value="paid">{incoming?"Cobradas":"Pagadas"}</option><option value="all">Todas</option>
     </select></div>
     {!visible.length && <div className="empty"><span className="empty-icon"><ReceiptText size={26}/></span>
       <p>{incoming && !entries.length ? "Aún no tienes cuentas por cobrar." : "No hay cuentas en esta lista."}</p>
       {filter!=="paid" && <button className="ghost" onClick={create}>{incoming?"Anotar una cuenta":"Anotar una deuda"}</button>}
     </div>}
     {visible.map(entry=>{
       const balance=outstanding(entry), paid=entry.amount-balance;
       return <article key={entry.id} className="debtrow">
         <div className="debtline"><div className="operation"><span className="op-icon creditor">{entry.person.slice(0,1).toUpperCase()}</span>
           <div><b>{entry.person}</b><small>{entry.note || dayName(entry.date)}{entry.exchangeId && " · Comisión de un cambio"}</small></div></div>
           <div className="debt-actions"><strong>{fmt(balance)} {entry.currency}</strong>
             {balance>0 ? <button className="ghost" onClick={()=>pay(entry)}>{incoming?"Registrar cobro":"Abonar"}</button> :
               <span className="pill">{incoming?"Cobrada":"Pagada"}</span>}
             <button className="icon" aria-label={"Editar cuenta de "+entry.person} onClick={()=>edit(entry)}><Pencil size={15}/></button>
           </div></div>
         {balance>0 && entry.reminder && <p className="collection-status">Vence el {dayName(entry.reminder.due)} · Aviso {entry.reminder.lead?"el día anterior":"el mismo día"} a las {entry.reminder.time}</p>}
         {incoming && paid>0 && <p className="collection-status">Cobraste {fmt(paid)} {entry.currency} · Falta {fmt(balance)} {entry.currency}</p>}
         <button className="textlink" aria-expanded={expanded===entry.id} onClick={()=>setExpanded(expanded===entry.id?"":entry.id)}>
           {incoming?"Detalle y cobros":"Detalle y abonos"} ({entry.payments.length}) <ChevronDown size={14}/></button>
         {expanded===entry.id && <div className="history"><p>{dayName(entry.date,{day:"numeric",month:"short",year:"numeric"})} · Monto original <b>{fmt(entry.amount)} {entry.currency}</b></p>
           {entry.payments.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(p=>{
             const saved = savedByReceipt.get(receiptKey({accountId:entry.id,paymentId:p.id}));
             return <div key={p.id}><p>{dayName(p.date,{day:"numeric",month:"short",year:"numeric"})} · {incoming?"Cobro":"Abono"} <b>{fmt(p.amount)} {entry.currency}</b></p>
               {incoming && entry.currency==="USD" && p.date<=today && (saved ? <small>Apartaste {fmt(saved)} USD</small>
                 : <button className="textlink" onClick={()=>setAside(fromReceipt(entry,p))}>Apartar de este cobro</button>)}
             </div>;
           })}
         </div>}
       </article>;
     })}
   </section>
 </>;
}
