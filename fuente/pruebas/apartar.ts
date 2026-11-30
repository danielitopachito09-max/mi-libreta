import assert from "node:assert/strict";
import {bookSchema, fresh, fromReceipt, outstanding, rounded, type Receivable} from "../lib/ledger";
import {createRecoveryCode, createSession, isProtectedBackup, makeBackup, openProtectedBackup} from "../lib/vault";

async function test() {
  const date = "2026-11-30";
  const account:Receivable = {id:"cuenta",date,person:"Prueba",currency:"USD",amount:1400,note:"",
    payments:[{id:"parcial",date,amount:900}]};
  const previous = bookSchema.parse({debts:[{...account,id:"otra"}],exchanges:[]});
  const book = {...previous,receivables:[account]};
  const receipt = fromReceipt(account,account.payments[0]);
  const amount = rounded(receipt.amount,20);
  const deposit = {id:"ahorro",date,amount,note:receipt.note,receipt:receipt.receipt};
  const withDeposit = bookSchema.parse({...book,savings:[deposit]});
  assert.equal(amount,180);
  assert.equal(receipt.amount-amount,720);
  assert.equal(outstanding(withDeposit.receivables[0]),500);
  assert.deepEqual(withDeposit.debts,previous.debts);
  assert.equal(book.savings.length,0);
  assert(bookSchema.safeParse({...book,savings:[{...deposit,amount:900}]}).success);
  assert(!bookSchema.safeParse({...book,savings:[deposit,{...deposit,id:"doble"}]}).success);
  assert(!bookSchema.safeParse({...book,savings:[{...deposit,amount:901}]}).success);
  assert(!bookSchema.safeParse({...book,savings:[{...deposit,date:"2026-11-29"}]}).success);
  assert(!bookSchema.safeParse({...fresh(),debts:[account],savings:[deposit]}).success);
  assert(!bookSchema.safeParse({...book,receivables:[{...account,currency:"COP"}],savings:[deposit]}).success);
  const code = createRecoveryCode(), session = await createSession("592016",code);
  const copy = await makeBackup(withDeposit,session);
  assert(isProtectedBackup(copy));
  assert.deepEqual(await openProtectedBackup(copy,code),withDeposit);
  assert.equal((await makeBackup(withDeposit,null)).format,"mi-libreta/5");
  console.log("Cobros, apartados parciales, historial, deudas y copia cifrada verificados.");
}
test().catch(error=>{console.error(error);process.exitCode=1;});
