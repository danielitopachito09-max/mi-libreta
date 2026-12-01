import {Miniflare} from "miniflare";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash, randomBytes} from "node:crypto";
import {build} from "esbuild";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {mkdtemp,rm} from "node:fs/promises";
import {fileURLToPath, pathToFileURL} from "node:url";
const temp=await mkdtemp(join(tmpdir(),"prueba-copia-"));
const bundle=join(temp,"cliente.cjs");
await build({entryPoints:[fileURLToPath(new URL("./cliente.ts",import.meta.url))],bundle:true,platform:"node",outfile:bundle});
const {default:client}=await import(pathToFileURL(bundle).href);
const source=await readFile(new URL("../worker.mjs",import.meta.url),"utf8");
const setup=randomBytes(24).toString("hex");
const mf=new Miniflare({modules:true,script:source,compatibilityDate:"2025-11-01",
 durableObjects:{COPIAS:{className:"BackupStore",useSQLite:true}},bindings:{HUELLA_DE_ACTIVACION:createHash("sha256").update(setup).digest("hex")}});
const ledger=client.fresh(), code=client.createRecoveryCode(), session=await client.createSession("792631",code);
ledger.notes.push({id:"nota",title:"Prueba privada",body:"Dato de prueba local"});
ledger.debts.push({id:"d",person:"Contacto de prueba",amount:12345,date:"2026-11-29",currency:"USD",note:"",payments:[]});
const memory=new Map();
globalThis.localStorage={setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k)??null};
const originalFetch=globalThis.fetch;let lastBody = "";
globalThis.fetch=async (url,init)=>{
 if (init.body) {lastBody=String(init.body);const sent=JSON.stringify(init);
   assert(!sent.includes(code));assert(!sent.includes("Contacto de prueba"));assert(!sent.includes("792631"));}
 return mf.dispatchFetch(url,init);
};
try {
 const api=await client.cloud();assert(api.cloudAvailable);
 const check=async()=>{};
 await assert.rejects(api.uploadCopy(ledger,session,client.createRecoveryCode(),"",check),/no corresponde/);
 await assert.rejects(api.uploadCopy(ledger,session,code,"",check),api.SetupRequired);
 const first=await api.uploadCopy(ledger,session,code,setup,check);
 assert(first.version);assert(!("book" in JSON.parse(lastBody)));assert(!("pin" in JSON.parse(lastBody)));
 const otherId=client.createRecoveryCode();
 await assert.rejects(api.downloadCopy(otherId),/No se encontró/);
 const restored=await api.downloadCopy(code);assert.equal(restored.stamp.version,first.version);
 assert.deepEqual(await client.openProtectedBackup(restored.copy,code),ledger);
 for(let i=0;i<24;i++)ledger.notes.push({id:"n"+i,title:"Texto "+i,body:"abc".repeat(1500)});
 const second=await api.uploadCopy(ledger,session,code,"",check);
 assert.notEqual(first.version,second.version);assert(lastBody.length>128000);
 const identity=await api.cloudIdentity(code);api.rememberStamp(identity,first);
 assert.equal((await api.uploadCopy(ledger,session,code,"",check)).version,second.version);
 api.rememberStamp(identity,first);await assert.rejects(api.uploadCopy(client.fresh(),session,code,"",check),/otra versión|versión distinta/);
 const copy=await api.downloadCopy(code);const restoredBook=await client.openProtectedBackup(copy.copy,code);
 assert.deepEqual(restoredBook,ledger);
 const phone=await client.createSession("417395",code);
 const saved={...phone.info,payload:await client.encryptBook(phone.key,restoredBook)};
 const access=await client.unlockVault(saved,"417395");
 assert.deepEqual(await client.decryptBook(access.key,saved.payload),ledger);
 console.log("Worker con SQLite: primera copia, actualización, respuesta perdida, conflicto, recuperación completa y nuevo PIN verificados con datos ficticios.");
} finally {globalThis.fetch=originalFetch;await mf.dispose();await rm(temp,{recursive:true,force:true});}
