import assert from "node:assert/strict";
import {bookSchema, bookWithExchange, outstanding, weekData, type Exchange, type Receivable} from "../lib/ledger";
import {createRecoveryCode, createSession, isProtectedBackup, makeBackup, openProtectedBackup} from "../lib/vault";

async function test() {
 const date="2026-11-28";
 const change:Exchange={id:"x", date, cash:450000, usdt:460350, rate:2.3, direction:"USDT", personal:.2, gain:900, note:""};
 const legacy=bookSchema.parse({exchanges:[change], debts:[], savings:[]});
 const owing:Receivable={id:"a",date,person:"Ejemplo",amount:900,currency:"USD",note:"",payments:[]};
 legacy.debts.push({...owing,id:"old",amount:2000});
 assert.deepEqual(legacy.receivables,[]);
 const linked=bookWithExchange(legacy,change,"Ejemplo");
 assert.equal(linked.receivables.length,1);
 const receipt=linked.receivables[0];
 const partial={...linked,receivables:[{...receipt,payments:[{id:"p1",date,amount:400}]}]};
 assert(bookSchema.safeParse(partial).success);
 assert.equal(outstanding(partial.receivables[0]),500);assert.equal(outstanding(partial.debts[0]),2000);
 const full={...partial,receivables:[{...partial.receivables[0],payments:[...partial.receivables[0].payments,{id:"p2",date,amount:500}]}]};
 assert.equal(outstanding(full.receivables[0]),0);
 assert.equal(weekData(full,"2026-11-23").total,900);
 assert.throws(()=>bookWithExchange(full,{...change,gain:899},""));
 assert.equal(bookWithExchange(full,change,"").receivables.length,1);
 assert(!bookSchema.safeParse({...full,receivables:[{...receipt,payments:[{id:"over",date,amount:901}]}]}).success);
 assert(!bookSchema.safeParse({...full,receivables:[receipt,{...receipt,id:"duplicate"}]}).success);
 const manual=bookSchema.parse({...legacy,receivables:[owing]});
 assert.equal(manual.exchanges.length,1);
 assert.equal((await makeBackup(manual,null)).format,"mi-libreta/3");
 const code=createRecoveryCode(),session=await createSession("512938",code);
 const backup=await makeBackup(full,session);assert(isProtectedBackup(backup));
 assert.equal(backup.format,"mi-libreta/cifrada/2");assert.deepEqual(await openProtectedBackup(backup,code),full);
 assert(isProtectedBackup(await makeBackup(legacy,session)));
 console.log("Cobro parcial y completo, cuentas anteriores, ganancia y copias verificadas.");
}
test().catch(e=>{console.error(e);process.exitCode=1;});
