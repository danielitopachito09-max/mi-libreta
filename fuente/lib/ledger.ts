import {z} from "zod";
const money=z.number().int().min(0).max(1e12);
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>{const d=new Date(s+"T12:00:00Z");return !isNaN(+d)&&d.toISOString().slice(0,10)===s});
const id=z.string().min(1).max(90);
const text=z.string().trim().max(200);
export const curr=["USD","USDT","COP","VES"] as const;
const exchange=z.object({id,date,direction:z.enum(["USDT","Efectivo"]),cash:money.positive(),usdt:money.positive(),rate:z.number().finite().min(0).max(100),personal:z.number().finite().min(0).max(100).nullable(),gain:money.nullable(),note:text});
const payment=z.object({id,date,amount:money.positive()});
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const alertTiming = z.object({due:date, lead:z.union([z.literal(0),z.literal(1)]), time:clock});
const personalNote = z.object({id,title:text.min(1),body:z.string().trim().min(1).max(5000)});
const monthlyBill = z.object({id,title:text.min(1),firstDue:date,time:clock,lead:z.union([z.literal(0),z.literal(1)]),
 amount:money.positive().nullable(),currency:z.enum(curr),paid:z.array(z.object({due:date,on:date})).max(2400)})
 .refine(b=>new Set(b.paid.map(p=>p.due)).size===b.paid.length);
const account = z.object({id, date, person:text.min(1), reminder:alertTiming.optional(), currency:z.enum(curr), amount:money.positive(), note:text, payments:z.array(payment).max(15000)});
function validPayments(entry: z.infer<typeof account>) {
 return entry.payments.every(p => p.date >= entry.date)
   && entry.payments.reduce((sum,p) => sum + p.amount,0) <= entry.amount
   && new Set(entry.payments.map(p => p.id)).size === entry.payments.length;
}
const debt = account.refine(validPayments);
const receivable = account.extend({exchangeId:id.optional()}).refine(validPayments);
const receipt = z.object({accountId:id, paymentId:id});
const deposit = z.object({id, date, amount: money.positive(), note: text, receipt:receipt.optional()});
export type Receipt = z.infer<typeof receipt>;
export const receiptKey = (link: Receipt) => JSON.stringify([link.accountId, link.paymentId]);
export const bookSchema = z.object({
 notes:z.array(personalNote).max(5000).default(()=>[]), bills:z.array(monthlyBill).max(1000).default(()=>[]),
 exchanges: z.array(exchange).max(25000),
 debts: z.array(debt).max(15000),
 receivables: z.array(receivable).max(15000).default(() => []),
 savings: z.array(deposit).max(15000).default(() => []),
}).refine(book => [book.exchanges, book.debts, book.receivables, book.savings,book.notes,book.bills].every(
 entries => new Set(entries.map(entry => entry.id)).size === entries.length
 )).refine(book => {
 const exchanges = new Map(book.exchanges.map(entry => [entry.id,entry]));
 const linked = new Set<string>();
 return book.receivables.every(entry => {
   if (!entry.exchangeId) return true;
   const source = exchanges.get(entry.exchangeId);
   if (!source || linked.has(entry.exchangeId) || entry.currency !== "USD" || entry.amount !== source.gain || entry.date !== source.date) return false;
   linked.add(entry.exchangeId);
   return true;
 });
}).refine(book => {
 const receipts = new Map<string, z.infer<typeof payment>>();
 for (const account of book.receivables) {
   if (account.currency !== "USD") continue;
   for (const payment of account.payments) {
     receipts.set(receiptKey({accountId:account.id, paymentId:payment.id}), payment);
   }
 }
 return book.savings.every(deposit => {
   if (!deposit.receipt) return true;
   const key = receiptKey(deposit.receipt);
   const payment = receipts.get(key);
   receipts.delete(key);
   return !!payment && deposit.amount <= payment.amount && deposit.date >= payment.date;
 });
});
export type Book=z.infer<typeof bookSchema>;
export type Exchange=Book["exchanges"][number];
export type Debt=Book["debts"][number];
export type Receivable=Book["receivables"][number];
export type AccountSide="debts"|"receivables";
export type Deposit = Book["savings"][number];
export type CollectedAmount = {amount:number; date:string; note:string; receipt?:Receipt};
export function fromReceipt(account:Receivable, payment:Receivable["payments"][number]):CollectedAmount {
 return {amount:payment.amount, date:payment.date, note:("Cobro de " + account.person).slice(0,200),
   receipt:{accountId:account.id, paymentId:payment.id}};
}
export const savingsGoalCents = 100 * 100;
export const fresh=():Book=>({exchanges:[],debts:[],receivables:[],savings:[],notes:[],bills:[]});
export const outstanding=(d:Debt)=>d.amount-d.payments.reduce((s,p)=>s+p.amount,0);
export const fmt=(c:number)=>new Intl.NumberFormat("es-VE",{minimumFractionDigits:2,maximumFractionDigits:2}).format(c/100);
export const dayName=(s:string,opts:Intl.DateTimeFormatOptions={day:"numeric",month:"short"})=>new Intl.DateTimeFormat("es-VE",opts).format(new Date(s+"T12:00:00"));
export function dateKey(d:Date){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
export function shift(s:string,n:number){const d=new Date(s+"T12:00:00");d.setDate(d.getDate()+n);return dateKey(d)}
export function monday(s:string){return shift(s,-((new Date(s+"T12:00:00").getDay()+6)%7))}
export const rounded=(v:number,p:number)=>Math.round(v*p/100);
export function weekData(book:Book,start:string){
 const end=shift(start,7),rows=book.exchanges.filter(r=>r.date>=start&&r.date<end).reverse().sort((a,b)=>b.date.localeCompare(a.date));
 const daily=Array.from({length:7},(_,i)=>rows.filter(r=>r.date===shift(start,i)).reduce((t,r)=>t+(r.gain??0),0));
 return {rows,daily,total:daily.reduce((s,n)=>s+n,0),cash:rows.reduce((s,r)=>s+r.cash,0),pending:rows.filter(r=>r.gain===null).length};
}
export function replaceItem<T extends {id:string}>(list:T[], item:T) {
 return list.some(row=>row.id===item.id) ? list.map(row=>row.id===item.id ? item : row) : [...list,item];
}
export function bookWithExchange(book:Book, item:Exchange, debtor:string): Book {
 const exchanges = replaceItem(book.exchanges,item);
 const linked = book.receivables.find(row => row.exchangeId === item.id);
 if (!linked && !debtor) return {...book,exchanges};
 if (item.gain === null || item.gain <= 0) throw Error("Indica la ganancia acordada para crear la cuenta por cobrar.");
 if (linked && (item.gain < linked.amount - outstanding(linked) || linked.payments.some(p=>p.date<item.date))) {
   throw Error("El cambio debe cubrir lo ya cobrado y tener una fecha anterior o igual al primer cobro.");
 }
 const entry:Receivable = {...linked,id:linked?.id ?? crypto.randomUUID(), exchangeId:item.id,
   person:linked?.person ?? debtor.trim(), date:item.date, amount:item.gain, currency:"USD",
   note:linked?.note ?? "", payments:linked?.payments ?? []};
 return {...book,exchanges,receivables:replaceItem(book.receivables,entry)};
}
