"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowLeftRight, Check, X} from "lucide-react";
import {curr,dateKey,dayName,fmt,outstanding,rounded,savingsGoalCents,type CollectedAmount,type Receivable,type Deposit,type Exchange,type AccountSide} from "../lib/ledger";
export function Dialog({title,onClose,children}:{title:string,onClose:()=>void,children:React.ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const el=ref.current;el?.showModal();return()=>el?.close()},[]);
 return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();onClose()}}><div className="dialog-head"><h2>{title}</h2><button className="icon" aria-label="Cerrar" onClick={onClose}><X size={20}/></button></div>{children}</dialog>
}
function Field({label,children}:{label:string,children:React.ReactNode}){return <label className="field"><span>{label}</span>{children}</label>}
const today=()=>dateKey(new Date());
const c=(s:string)=>Math.round(Number(s)*100);
const plain=(n:number)=>String(n/100);
export function ExchangeForm({item,save,busy,linked,people}:{item?:Exchange,save:(r:Exchange,debtor:string,collected:boolean)=>Promise<void>,busy:boolean,linked?:Receivable,people:string[]}){
 const [date,setDate]=useState(item?.date??today),[direction,dir]=useState<Exchange["direction"]>(item?.direction??"USDT");
 const [cash,setCash]=useState(item?plain(item.cash):""),[rate,setRate]=useState(String(item?.rate??2.3));
 const [part,setPart]=useState(item?.personal==null?(item?"":"0.2"):String(item.personal));
 const [mode,setMode]=useState(item&&item.personal===null?(item.gain===null?"Pendiente":"Monto fijo"):"Porcentaje");
 const [fixed,setFixed]=useState(item?.gain!=null?plain(item.gain):""),[note,setNote]=useState(item?.note??"");
 const [later,setLater]=useState(false),[debtor,setDebtor]=useState("");
 const [collected,setCollected]=useState(false);
 const computed=c(cash)+rounded(c(cash),Number(rate));
 const [usdtOverride,setOverride]=useState(item&&item.usdt!==item.cash+rounded(item.cash,item.rate)?plain(item.usdt):"");
 const gain=mode==="Pendiente"?null:mode==="Monto fijo"?c(fixed):rounded(c(cash),Number(part));
 function applyRate(s:string){setRate(s);if(mode==="Porcentaje"&&!item){if(Number(s)===2.3)setPart("0.2");else if(Number(s)===2.5)setPart("0.1");else setPart("")}}
 return <form onSubmit={async e=>{e.preventDefault();await save({id:item?.id??crypto.randomUUID(),date,direction,cash:c(cash),usdt:usdtOverride?c(usdtOverride):computed,rate:Number(rate),personal:mode==="Porcentaje"?Number(part):null,gain,note},later ? debtor.trim() : "",!item && !later && collected)}}>
 <div className="form-grid"><Field label="Fecha"><input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></Field><Field label="Yo entregué"><select value={direction} onChange={e=>dir(e.target.value as Exchange["direction"])}><option>USDT</option><option>Efectivo</option></select></Field>
 <Field label="Efectivo (USD)"><input autoFocus type="number" inputMode="decimal" min=".01" step=".01" required placeholder="0,00" value={cash} onChange={e=>setCash(e.target.value)}/></Field><Field label="Porcentaje del cambio"><input type="number" inputMode="decimal" min="0" max="100" step="any" required value={rate} onChange={e=>applyRate(e.target.value)}/></Field>
 <Field label="Cómo gano"><select value={mode} onChange={e=>setMode(e.target.value)}>{["Porcentaje","Monto fijo","Pendiente"].map(x=><option key={x}>{x}</option>)}</select></Field>
 {mode==="Porcentaje"?<Field label="Mi porcentaje sobre el efectivo"><input type="number" step="any" min="0" max="100" required value={part} onChange={e=>setPart(e.target.value)}/></Field>:mode==="Monto fijo"?<Field label="Mi ganancia (USD)"><input type="number" step=".01" min="0" required value={fixed} onChange={e=>setFixed(e.target.value)}/></Field>:null}</div>
 <details className="extra" open={usdtOverride?true:undefined}><summary>Ajustar el monto real en USDT</summary><Field label="USDT entregados o recibidos"><input type="number" step=".01" min=".01" value={usdtOverride} placeholder={plain(computed)} onChange={e=>setOverride(e.target.value)}/></Field></details>
 <Field label="Nota (opcional)"><input maxLength={200} value={note} onChange={e=>setNote(e.target.value)} placeholder="Por ejemplo, pago conjunto del socio"/></Field>
 <div className="calc"><div><small>Monto en USDT</small><strong>{fmt(usdtOverride?c(usdtOverride):computed)}</strong></div><div><small>Mi ganancia</small><strong>{gain===null?"Pendiente":fmt(gain)+" USD"}</strong></div></div>
 {linked ? <p className="help">Esta comisión figura en Me deben a nombre de {linked.person}.</p> :
   <><label className="pay-later"><input type="checkbox" checked={later} onChange={e=>setLater(e.target.checked)}/>Me pagan después</label>
     {!item && !later && date<=today() && gain!==null && gain>0 && <label className="pay-later"><input type="checkbox" checked={collected} onChange={e=>setCollected(e.target.checked)}/>Ya cobré y quiero apartar para ahorros</label>}
     {later && <><Field label="¿Quién te debe la comisión?"><input maxLength={200} required value={debtor} list="personas-cobro" onChange={e=>setDebtor(e.target.value)}/></Field>
       <datalist id="personas-cobro">{people.map(person=><option key={person} value={person}/>)}</datalist>
       <p className="help">{gain===null || gain<=0 ? "Indica cuánto te van a pagar para crear la cuenta por cobrar." : "Al guardar, tu ganancia aparecerá también en Me deben como pendiente de cobro."}</p></>}
   </>}
 <button className="primary wide" disabled={busy || (later && (!debtor.trim() || gain===null || gain<=0))}><Check size={17}/>{busy?"Guardando…":"Guardar cambio"}</button></form>;
}
export function DebtForm({item,save,busy,side}:{item?:Receivable,save:(d:Receivable)=>Promise<void>,busy:boolean,side:AccountSide}){
 const [person,setPerson]=useState(item?.person??""),[date,setDate]=useState(item?.date??today),[amount,setAmount]=useState(item?plain(item.amount):""),[currency,setCurrency]=useState<Receivable["currency"]>(item?.currency??"USD"),[note,setNote]=useState(item?.note??"");
 const incoming=side==="receivables";
 const [due,setDue]=useState(item?.reminder?.due??""),[lead,setLead]=useState<0|1>(item?.reminder?.lead??(incoming?0:1)),[time,setTime]=useState(item?.reminder?.time??"09:00");
 const linked=!!item?.exchangeId;
 const paid=item?item.amount-outstanding(item):0;
 return <form onSubmit={async e=>{e.preventDefault();await save({...item,id:item?.id??crypto.randomUUID(),date,person:person.trim(),currency,amount:c(amount),note,reminder:due?{due,lead,time}:undefined,payments:item?.payments??[]})}}>
 <Field label={incoming?"¿Quién te debe?":"¿A quién le debes?"}><input autoFocus required maxLength={200} value={person} onChange={e=>setPerson(e.target.value)} placeholder="Nombre de la persona"/></Field>
 <div className="form-grid"><Field label="Monto original"><input disabled={linked} inputMode="decimal" type="number" step=".01" min={Math.max(1,paid)/100} required value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0,00"/></Field><Field label="Moneda"><select value={currency} disabled={linked || paid>0} onChange={e=>setCurrency(e.target.value as Receivable["currency"])}>{curr.map(x=><option key={x}>{x}</option>)}</select></Field></div>
 <Field label={incoming?"Fecha de la cuenta":"Fecha de la deuda"}><input disabled={linked} required type="date" max={item?.payments.length?item.payments.map(p=>p.date).sort()[0]:undefined} value={date} onChange={e=>setDate(e.target.value)}/></Field>
 <Field label="Motivo (opcional)"><input value={note} maxLength={200} onChange={e=>setNote(e.target.value)} placeholder={incoming?"Por ejemplo, comisión de dos cambios":"¿Por qué le debes?"}/></Field>
 <Field label="Fecha de vencimiento (opcional)"><input type="date" value={due} onChange={e=>setDue(e.target.value)}/></Field>
 {due&&<div className="form-grid"><Field label="Avisarme"><select value={lead} onChange={e=>setLead(Number(e.target.value) as 0|1)}><option value="1">El día anterior</option><option value="0">El mismo día</option></select></Field><Field label="Hora del aviso"><input required type="time" value={time} onChange={e=>setTime(e.target.value)}/></Field></div>}
 {linked && <p className="help">El monto y la fecha se actualizan al editar el cambio vinculado.</p>}
 <button className="primary wide" disabled={busy||!person.trim()}><Check size={17}/>{busy?"Guardando…":incoming?"Guardar cuenta":"Guardar deuda"}</button></form>
}
export function PaymentForm({debt,save,busy,side}:{debt:Receivable,save:(d:Receivable)=>Promise<void>,busy:boolean,side:AccountSide}){
 const incoming=side==="receivables";
 const balance=outstanding(debt);const [amount,setAmount]=useState(""),[date,setDate]=useState(today);
 return <form onSubmit={async e=>{e.preventDefault();await save({...debt,payments:[...debt.payments,{id:crypto.randomUUID(),date,amount:c(amount)}]})}}>
 <div className="balance"><span>{incoming ? debt.person+" te debe" : "Le debes a "+debt.person}</span><strong>{fmt(balance)} {debt.currency}</strong></div>
 <div className="form-grid"><Field label={(incoming?"Monto cobrado (":"Abono (")+debt.currency+")"}><input autoFocus required inputMode="decimal" type="number" min=".01" max={plain(balance)} step=".01" value={amount} onChange={e=>setAmount(e.target.value)}/></Field><Field label={incoming?"Fecha del cobro":"Fecha del abono"}><input type="date" required min={debt.date} value={date} onChange={e=>setDate(e.target.value)}/></Field></div>
 <button type="button" className="textlink" onClick={()=>setAmount(plain(balance))}>Usar el saldo completo</button>
 <div className="calc"><span>{incoming?"Queda por cobrar":"Saldo después del abono"}</span><strong>{fmt(Math.max(0,balance-c(amount)))} {debt.currency}</strong></div><button className="primary wide" disabled={busy}><Check size={17}/>{busy?"Guardando…":incoming?"Guardar cobro":"Guardar abono"}</button></form>
}
export function SetAsideForm({collection, busy, save, skip}: {
 collection:CollectedAmount; busy:boolean; save:(deposit:Deposit)=>Promise<void>; skip:()=>void;
}) {
 const suggestion = rounded(collection.amount,20);
 const [amount,setAmount] = useState(suggestion ? plain(suggestion) : "");
 const cents = c(amount);
 const valid = Number.isSafeInteger(cents) && cents>0 && cents<=collection.amount;
 return <form onSubmit={async event => {
   event.preventDefault();
   if (!valid || busy) return;
   await save({id:crypto.randomUUID(),date:today(),amount:cents,note:collection.note,
     ...(collection.receipt ? {receipt:collection.receipt} : {})});
 }}>
   <div className="balance"><span>Cobro recibido</span><strong>{fmt(collection.amount)} USD</strong></div>
   <Field label="¿Cuánto apartaste para tu meta de ahorro?">
     <input autoFocus required type="number" inputMode="decimal" min=".01" max={plain(collection.amount)}
       step=".01" value={amount} onChange={e=>setAmount(e.target.value)} />
   </Field>
   <p className="help">La sugerencia es el 20 %. Puedes elegir otro monto para tu meta de {savingsGoalCents / 100} USD.</p>
   <div className="calc" aria-live="polite"><span>Te queda de este cobro</span><strong>{valid ? fmt(collection.amount-cents)+" USD" : "—"}</strong></div>
   <button className="primary wide" disabled={busy || !valid}><Check size={17}/>{busy ? "Guardando…" : valid ? "Ya aparté "+fmt(cents)+" USD" : "Confirmar ahorro"}</button>
   <button className="ghost wide" type="button" disabled={busy} onClick={skip}>Ahora no</button>
 </form>;
}
export function DepositForm({item, busy, save, collection}: {
 item?: Deposit;
 collection?: CollectedAmount;
 busy: boolean;
 save: (deposit: Deposit) => Promise<void>;
}) {
 const [amount, setAmount] = useState(item ? plain(item.amount) : "");
 const [date, setDate] = useState(item?.date ?? today);
 const [note, setNote] = useState(item?.note ?? "");
 return <form onSubmit={async event => {
   event.preventDefault();
   await save({...item,id: item?.id ?? crypto.randomUUID(), amount: c(amount), date, note: note.trim()});
 }}>
   <Field label="Monto que apartaste (USD)">
     <input type="number" inputMode="decimal" autoFocus required min=".01" max={collection ? plain(collection.amount) : "10000000000"}
       step=".01" placeholder="0,00" value={amount} onChange={event => setAmount(event.target.value)}/>
   </Field>
   <Field label="Fecha del ahorro">
     <input type="date" required min={collection?.date} value={date} onChange={event => setDate(event.target.value)}/>
   </Field>
   <Field label="Nota (opcional)">
     <input maxLength={200} value={note} placeholder="Por ejemplo, del cambio de hoy"
       onChange={event => setNote(event.target.value)}/>
   </Field>
   <button className="primary wide" disabled={busy}><Check size={17}/>{busy ? "Guardando…" : "Guardar ahorro"}</button>
 </form>;
}
