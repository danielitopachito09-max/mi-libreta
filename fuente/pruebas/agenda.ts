import assert from "node:assert/strict";
import {agendaItems,billDue,monthlyDate,instants} from "../lib/agenda";
import {bookSchema,fresh,type Debt} from "../lib/ledger";
import {makeBackup,createSession,createRecoveryCode,openProtectedBackup,isProtectedBackup} from "../lib/vault";
async function test(){
 const book=fresh();
 assert.equal(monthlyDate("2028-01-31",1),"2028-02-29");
 assert.equal(monthlyDate("2027-01-31",1),"2027-02-28");
 const bill={id:"b",title:"Servicio",firstDue:"2027-01-31",amount:null,currency:"USD" as const,time:"09:30",lead:1 as const,paid:[{due:"2027-01-31",on:"2027-01-30"}]};
 assert.equal(billDue(bill),"2027-02-28");
 bill.paid.push({due:"2027-02-28",on:"2027-02-28"});assert.equal(billDue(bill),"2027-03-31");
 book.bills.push(bill);
 book.notes.push({id:"n",title:"Nota de prueba",body:"texto local"});
 const d:Debt={id:"d",person:"Ejemplo",date:"2027-01-01",amount:900,currency:"USD",note:"",payments:[{id:"a",date:"2027-01-02",amount:300}],reminder:{due:"2027-03-05",time:"08:25",lead:0}};
 book.receivables.push(d);
 const now=+new Date("2027-03-01T07:00:00"), date=+new Date("2027-03-05T08:25:00");
 assert(agendaItems(book).find(r=>r.group==="receivables")!.detail.includes("6,00"));
 assert(instants(book,now).includes(date));assert(instants(book,now).every(Number.isInteger));
 assert(instants(book,now).includes(+new Date("2027-03-30T09:30:00")));
 d.payments.push({id:"b",date:"2027-03-01",amount:600});assert(!instants(book,now).includes(date));
 assert.equal(bookSchema.parse({exchanges:[],debts:[]}).notes.length,0);
 const code=createRecoveryCode(),session=await createSession("384532",code),copy=await makeBackup(book,session);
 assert(isProtectedBackup(copy));assert.equal(copy.format,"mi-libreta/cifrada/3");
 assert(!JSON.stringify(copy).includes("texto local"));assert.deepEqual(await openProtectedBackup(copy,code),book);
 assert.equal((await makeBackup(book,null)).format,"mi-libreta/4");
 console.log("Agenda, fechas de fin de mes, cobros parciales y copias con PIN verificados.");
}
test().catch(e=>{console.error(e);process.exitCode=1;});
