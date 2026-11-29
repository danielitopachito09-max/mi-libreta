import {dateKey,shift,outstanding,fmt,type Book,type AccountSide} from "./ledger";
export type Bill=Book["bills"][number];
export type Note=Book["notes"][number];
export function monthlyDate(first:string,offset:number) {
 const [year,month,day]=first.split("-").map(Number);
 const end=new Date(year,month+offset,0,12);
 end.setDate(Math.min(day,end.getDate()));
 return dateKey(end);
}
export function billDue(bill:Bill) {
 const paid=new Set(bill.paid.map(p=>p.due));
 let i=0;
 while(paid.has(monthlyDate(bill.firstDue,i))) i++;
 return monthlyDate(bill.firstDue,i);
}
export type DueItem={group:AccountSide|"bills";id:string;title:string;detail:string;due:string;lead:0|1;time:string};
export function agendaItems(book:Book):DueItem[] {
 const rows:DueItem[]=book.bills.map(b=>({group:"bills",id:b.id,title:b.title,detail:"Pago mensual"+(b.amount?" · "+fmt(b.amount)+" "+b.currency:""),due:billDue(b),lead:b.lead,time:b.time}));
 for(const side of ["debts","receivables"] as const) for(const a of book[side]){
   if(outstanding(a)>0&&a.reminder) rows.push({group:side,id:a.id,title:a.person,detail:(side==="debts"?"Por pagar":"Por cobrar")+" · "+fmt(outstanding(a))+" "+a.currency,...a.reminder});
 }
 return rows.sort((a,b)=>a.due.localeCompare(b.due)||a.title.localeCompare(b.title));
}
// Only instants leave the device. All labels, balances and identifiers stay in the book.
export function instants(book:Book,now=Date.now()) {
 const times=new Set<number>();
 function add(due:string,lead:number,time:string){const t=new Date(shift(due,-lead)+"T"+time+":00").getTime();if(t>=now-86400000)times.add(t);}
 for(const row of agendaItems(book))if(row.group!=="bills")add(row.due,row.lead,row.time);
 for(const bill of book.bills){
   const today=new Date(now),start=new Date(bill.firstDue+"T12:00:00");
   const offset=Math.max(0,(today.getFullYear()-start.getFullYear())*12+today.getMonth()-start.getMonth()-1);
   const paid=new Set(bill.paid.map(p=>p.due));
   for(let i=offset;i<offset+25;i++){const d=monthlyDate(bill.firstDue,i);if(!paid.has(d))add(d,bill.lead,bill.time);}
 }
 return [...times].sort((a,b)=>a-b);
}
