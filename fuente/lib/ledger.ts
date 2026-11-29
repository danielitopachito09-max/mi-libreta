import {z} from "zod";
const money=z.number().int().min(0).max(1e12);
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>{const d=new Date(s+"T12:00:00Z");return !isNaN(+d)&&d.toISOString().slice(0,10)===s});
const id=z.string().min(1).max(90);
const text=z.string().trim().max(200);
export const curr=["USD","USDT","COP","VES"] as const;
const exchange=z.object({id,date,direction:z.enum(["USDT","Efectivo"]),cash:money.positive(),usdt:money.positive(),rate:z.number().finite().min(0).max(100),personal:z.number().finite().min(0).max(100).nullable(),gain:money.nullable(),note:text});
const payment=z.object({id,date,amount:money.positive()});
const debt=z.object({id,date,person:text.min(1),currency:z.enum(curr),amount:money.positive(),note:text,payments:z.array(payment).max(15000)}).refine(d=>d.payments.every(p=>p.date>=d.date)&&d.payments.reduce((s,p)=>s+p.amount,0)<=d.amount&&new Set(d.payments.map(p=>p.id)).size===d.payments.length);
const deposit = z.object({id, date, amount: money.positive(), note: text});
export const bookSchema = z.object({
 exchanges: z.array(exchange).max(25000),
 debts: z.array(debt).max(15000),
 savings: z.array(deposit).max(15000).default(() => []),
}).refine(book => [book.exchanges, book.debts, book.savings].every(
 entries => new Set(entries.map(entry => entry.id)).size === entries.length
));
export type Book=z.infer<typeof bookSchema>;
export type Exchange=Book["exchanges"][number];
export type Debt=Book["debts"][number];
export type Deposit = Book["savings"][number];
export const savingsGoalCents = 100 * 100;
export const fresh=():Book=>({exchanges:[],debts:[],savings:[]});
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