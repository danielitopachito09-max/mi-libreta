import assert from "node:assert/strict";
import {fresh} from "../lib/ledger";
import {createRecoveryCode,createSession,encryptBook,decryptBook,unlockVault,resetVaultPIN,makeBackup,isProtectedBackup,openProtectedBackup} from "../lib/vault";
async function test() {
  const book=fresh(); book.savings.push({id:"example",date:"2026-11-28",amount:300,note:"private sample"});
  const code=createRecoveryCode(), first="613948", second="781395";
  const session=await createSession(first,code);
  const vault={...session.info,payload:await encryptBook(session.key,book)};
  assert(!JSON.stringify(vault).includes("private sample"));
  const access=await unlockVault(vault,first);
  assert.deepEqual(await decryptBook(access.key,vault.payload),book);
  await assert.rejects(unlockVault(vault,"111111"));
  const changed=await resetVaultPIN(vault,code,second);
  const updated={...changed.info,payload:vault.payload};
  await assert.rejects(unlockVault(updated,first));
  assert.deepEqual(await decryptBook((await unlockVault(updated,second)).key,updated.payload),book);
  const copy=await makeBackup(book,session);assert(isProtectedBackup(copy));
  assert(!("pin" in copy));assert(!("book" in copy));assert.deepEqual(await openProtectedBackup(copy,code),book);
  await assert.rejects(openProtectedBackup(copy,createRecoveryCode()));
  const broken={...copy,payload:{...copy.payload,data:(copy.payload.data[0]==="a"?"b":"a")+copy.payload.data.slice(1)}};
  await assert.rejects(openProtectedBackup(broken,code));
  assert.deepEqual(await makeBackup(book,null),{format:"mi-libreta/2",book});
  console.log("PIN, recovery, authenticated encryption, plain and protected backups passed.");
}
test().catch(e=>{console.error(e);process.exitCode=1;});
