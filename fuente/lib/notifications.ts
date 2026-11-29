import {instants} from "./agenda";
import type {Book} from "./ledger";
const endpoint="https://avisos-cambios-daniel.jocundsquirrel6.chatgpt.site";
const storageKey="cambios-daniel:mi-libreta:avisos";
type Device={token:string;enabled:boolean};
function device():Device|null {
 const raw=localStorage.getItem(storageKey);
 return raw?JSON.parse(raw):null;
}
function store(d:Device){localStorage.setItem(storageKey,JSON.stringify(d));}
const bytes=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
export function enabled(){try{return !!device()?.enabled;}catch{return false;}}
export function possible(){return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;}
async function post(route:string,d:Device,subscription:PushSubscription,extra={}){
 const r=await fetch(endpoint+route,{method:"POST",credentials:"omit",headers:{"Content-Type":"application/json",Authorization:"Bearer "+d.token},body:JSON.stringify({subscription:subscription.toJSON(),...extra}),signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error(r.status===429?"Espera medio minuto para repetir la prueba.":"El servicio de avisos no pudo completar la solicitud.");
}
let queue:Promise<void>=Promise.resolve();
function serial(job:()=>Promise<void>){const run=queue.then(job,job);queue=run.catch(()=>{});return run;}
async function subscription(){return (await navigator.serviceWorker.ready).pushManager.getSubscription();}
export function sync(book:Book,revision:number){return serial(async()=>{
 const d=device();if(!d?.enabled)return;
 const sub=await subscription();if(!sub||Notification.permission!=="granted")throw Error("Revisa el permiso de notificaciones en los ajustes del iPhone.");
 await post("/sync",d,sub,{times:instants(book),revision});
});}
export async function enable(book:Book,revision:number){
 if(!possible())throw Error("Abre Cambios Daniel desde su icono en la pantalla de inicio del iPhone.");
 const permission=await Notification.requestPermission();
 if(permission!=="granted")throw Error("Para recibir avisos, permite las notificaciones de Cambios Daniel en Ajustes.");
 await serial(async()=>{
   let d=device();
   if(!d){d={token:btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_"),enabled:false};store(d);}
   const registration=await navigator.serviceWorker.ready;
   let sub=await registration.pushManager.getSubscription();
   if(!sub){
     const res=await fetch(endpoint+"/key",{credentials:"omit",signal:AbortSignal.timeout(15000)});if(!res.ok)throw Error("No se pudo conectar con el servicio de avisos.");
     const {key}=await res.json();sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(key)});
   }
   await post("/sync",d,sub,{times:instants(book),revision});store({...d,enabled:true});
 });
}
export function disable(){return serial(async()=>{
 const d=device();if(!d)return;const sub=await subscription();
 if(sub){await post("/off",d,sub);await sub.unsubscribe();}
 store({...d,enabled:false});
});}
export async function testPush(){
 const d=device(),sub=await subscription();
 if(!d?.enabled||!sub)throw Error("Activa primero los avisos de este dispositivo.");
 await post("/test",d,sub);
}
