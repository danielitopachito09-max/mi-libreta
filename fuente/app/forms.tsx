"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowLeftRight, Check, X} from "lucide-react";
import {curr,dateKey,dayName,fmt,outstanding,rounded,type Debt,type Deposit,type Exchange} from "../lib/ledger";
export function Dialog({title,onClose,children}:{title:string,onClose:()=>void,children:React.ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const el=ref.current;el?.showModal();return()=>el?.close()},[]);
 return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();onClose()}}><div className="dialog-head"><h2>{title}</h2><button className="icon" aria-label="Cerrar" onClick={onClose}><X size={20}/></button></div>{children}</dialog>
}
function Field({label,children}:{label:string,children:React.ReactNode}){return <label className="field"><span>{label}</span>{children}</label>}
const today=()=>dateKey(new Date());
const c=(s:string)=>Math.round(Number(s)*100);
const plain=(n:number)=>String(n/100);
export function ExchangeForm({item,save,busy}:{item?:Exchange,save:(r:Exchange)=>Promise<void>,busy:boolean}){
 const [date,setDate]=useState(item?.date??today),[direction,dir]=useState<Exchange["direction"]>(item?.direction??"USDT");
 const [cash,setCash]=useState(item?plain(item.cash):""),[rate,setRate]=useState(String(item?.rate??2.3));
 const [part,setPart]=useState(item?.personal==null?(item?"":"0.2"):String(item.personal));
 const [mode,setMode]=useState(item&&item.personal===null?(item.gain===null?"Pendiente":"Monto fijo"):"Porcentaje");
 const [fixed,setFixed]=useState(item?.gain!=null?plain(item.gain):""),[note,setNote]=useState(item?.note??"");
 const computed=c(cash)+rounded(c(cash),Number(rate));
 const [usdtOverride,setOverride]=useState(item&&item.usdt!==item.cash+rounded(item.cash,item.rate)?plain(item.usdt):"");
 const gain=mode==="Pendiente"?null:mode==="Monto fijo"?c(fixed):rounded(c(cash),Number(part));
 function applyRate(s:string){setRate(s);if(mode==="Porcentaje"&&!item){if(Number(s)===2.3)setPart("0.2");else if(Number(s)===2.5)setPart("0.1");else setPart("")}}
 return <form onSubmit={async e=>{e.preventDefault();await save({id:item?.id??crypto.randomUUID(),date,direction,cash:c(cash),usdt:usdtOverride?c(usdtOverride):computed,rate:Number(rate),personal:mode==="Porcentaje"?Number(part):null,gain,note})}}>
 <div className="form-grid"><Field label="Fecha"><input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></Field><Field label="Yo entregué"><select value={direction} onChange={e=>dir(e.target.value as Exchange["direction"])}><option>USDT</option><option>Efectivo</option></select></Field>
 <Field label="Efectivo (USD)"><input autoFocus type="number" inputMode="decimal" min=".01" step=".01" required placeholder="0,00" value={cash} onChange={e=>setCash(e.target.value)}/></Field><Field label="Porcentaje del cambio"><input type="number" inputMode="decimal" min="0" max="100" step="any" required value={rate} onChange={e=>applyRate(e.target.value)}/></Field>
 <Field label="Cómo gano"><select value={mode} onChange={e=>setMode(e.target.value)}>{["Porcentaje","Monto fijo","Pendiente"].map(x=><option key={x}>{x}</option>)}</select></Field>
 {mode==="Porcentaje"?<Field label="Mi porcentaje sobre el efectivo"><input type="number" step="any" min="0" max="100" required value={part} onChange={e=>setPart(e.target.value)}/></Field>:mode==="Monto fijo"?<Field label="Mi ganancia (USD)"><input type="number" step=".01" min="0" required value={fixed} onChange={e=>setFixed(e.target.value)}/></Field>:null}</div>
 <details className="extra" open={usdtOverride?true:undefined}><summary>Ajustar el monto real en USDT</summary><Field label="USDT entregados o recibidos"><input type="number" step=".01" min=".01" value={usdtOverride} placeholder={plain(computed)} onChange={e=>setOverride(e.target.value)}/></Field></details>
 <Field label="Nota (opcional)"><input maxLength={200} value={note} onChange={e=>setNote(e.target.value)} placeholder="Por ejemplo, pago conjunto del socio"/></Field>
 <div className="calc"><div><small>Monto en USDT</small><strong>{fmt(usdtOverride?c(usdtOverride):computed)}</strong></div><div><small>Mi ganancia</small><strong>{gain===null?"Pendiente":fmt(gain)+" USD"}</strong></div></div>
 <button className="primary wide" disabled={busy}><Check size={17}/>{busy?"Guardando…":"Guardar cambio"}</button></form>;
}
export function DebtForm({item,save,busy}:{item?:Debt,save:(d:Debt)=>Promise<void>,busy:boolean}){
 const [person,setPerson]=useState(item?.person??""),[date,setDate]=useState(item?.date??today),[amount,setAmount]=useState(item?plain(item.amount):""),[currency,setCurrency]=useState<Debt["currency"]>(item?.currency??"USD"),[note,setNote]=useState(item?.note??"");
 const paid=item?item.amount-outstanding(item):0;
 return <form onSubmit={async e=>{e.preventDefault();await save({id:item?.id??crypto.randomUUID(),date,person:person.trim(),currency,amount:c(amount),note,payments:item?.payments??[]})}}>
 <Field label="¿A quién le debes?"><input autoFocus required maxLength={200} value={person} onChange={e=>setPerson(e.target.value)} placeholder="Nombre de la persona"/></Field>
 <div className="form-grid"><Field label="Monto original"><input type="number" step=".01" min={Math.max(1,paid)/100} required value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0,00"/></Field><Field label="Moneda"><select value={currency} disabled={paid>0} onChange={e=>setCurrency(e.target.value as Debt["currency"])}>{curr.map(x=><option key={x}>{x}</option>)}</select></Field></div>
 <Field label="Fecha de la deuda"><input required type="date" max={item?.payments.length?item.payments.map(p=>p.date).sort()[0]:undefined} value={date} onChange={e=>setDate(e.target.value)}/></Field>
 <Field label="Motivo (opcional)"><input value={note} maxLength={200} onChange={e=>setNote(e.target.value)} placeholder="¿Por qué le debes?"/></Field>
 <button className="primary wide" disabled={busy||!person.trim()}><Check size={17}/>{busy?"Guardando…":"Guardar deuda"}</button></form>
}
export function PaymentForm({debt,save,busy}:{debt:Debt,save:(d:Debt)=>Promise<void>,busy:boolean}){
 const balance=outstanding(debt);const [amount,setAmount]=useState(""),[date,setDate]=useState(today);
 return <form onSubmit={async e=>{e.preventDefault();await save({...debt,payments:[...debt.payments,{id:crypto.randomUUID(),date,amount:c(amount)}]})}}>
 <div className="balance"><span>Le debes a {debt.person}</span><strong>{fmt(balance)} {debt.currency}</strong></div>
 <div className="form-grid"><Field label={"Abono ("+debt.currency+")"}><input autoFocus required type="number" min=".01" max={plain(balance)} step=".01" value={amount} onChange={e=>setAmount(e.target.value)}/></Field><Field label="Fecha del abono"><input type="date" required min={debt.date} value={date} onChange={e=>setDate(e.target.value)}/></Field></div>
 <button type="button" className="textlink" onClick={()=>setAmount(plain(balance))}>Usar el saldo completo</button>
 <div className="calc"><span>Saldo después del abono</span><strong>{fmt(Math.max(0,balance-c(amount)))} {debt.currency}</strong></div><button className="primary wide" disabled={busy}><Check size={17}/>{busy?"Guardando…":"Guardar abono"}</button></form>
}
export function DepositForm({item, busy, save}: {
 item?: Deposit;
 busy: boolean;
 save: (deposit: Deposit) => Promise<void>;
}) {
 const [amount, setAmount] = useState(item ? plain(item.amount) : "");
 const [date, setDate] = useState(item?.date ?? today);
 const [note, setNote] = useState(item?.note ?? "");
 return <form onSubmit={async event => {
   event.preventDefault();
   await save({id: item?.id ?? crypto.randomUUID(), amount: c(amount), date, note: note.trim()});
 }}>
   <Field label="Monto que apartaste (USD)">
     <input type="number" inputMode="decimal" autoFocus required min=".01" max="10000000000"
       step=".01" placeholder="0,00" value={amount} onChange={event => setAmount(event.target.value)}/>
   </Field>
   <Field label="Fecha del ahorro">
     <input type="date" required value={date} onChange={event => setDate(event.target.value)}/>
   </Field>
   <Field label="Nota (opcional)">
     <input maxLength={200} value={note} placeholder="Por ejemplo, del cambio de hoy"
       onChange={event => setNote(event.target.value)}/>
   </Field>
   <button className="primary wide" disabled={busy}><Check size={17}/>{busy ? "Guardando…" : "Guardar ahorro"}</button>
 </form>;
}
