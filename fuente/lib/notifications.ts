import {instants} from "./agenda";
import type {Book} from "./ledger";

const endpoint="https://avisos-cambios-daniel.jocundsquirrel6.chatgpt.site";
// Public VAPID key for this service. Safari can subscribe during the original tap.
const applicationServerKey="BERlPbusRrFsUhxqz_Hf6gj04GmaDHUkMH7xDYGEOz1HwcxMojKG2u26KRYMv1QcsDNx3YcltsFOaOkpPYjwhwo";
const storageKey="cambios-daniel:mi-libreta:avisos";
const permissionHelp="Los avisos están desactivados. En el iPhone entra en Ajustes → Notificaciones → Cambios Daniel y activa Permitir notificaciones.";
type Device={token:string;enabled:boolean};
function device():Device|null {
 const raw=localStorage.getItem(storageKey);
 return raw?JSON.parse(raw):null;
}
function store(d:Device){
 localStorage.setItem(storageKey,JSON.stringify(d));
 window.dispatchEvent(new Event("avisos-configurados"));
}
export function enabled(){try{return !!device()?.enabled;}catch{return false;}}
export function possible(){return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;}
export function prepare():Promise<ServiceWorkerRegistration>{
 return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error("Todavía no se ha cargado el sistema de avisos. Abre la app con internet y vuelve a intentarlo.")),12000);
   navigator.serviceWorker.ready.then(r=>{clearTimeout(timer);resolve(r);},()=>{clearTimeout(timer);reject(Error("No se pudo preparar el sistema de avisos. Cierra la app y vuelve a abrirla desde su icono."));});
 });
}
async function post(route:string,d:Device,subscription:PushSubscription,extra={}){
 let r:Response;
 try{
   r=await fetch(endpoint+route,{method:"POST",mode:"cors",credentials:"omit",referrerPolicy:"no-referrer",
     headers:{"Content-Type":"text/plain;charset=UTF-8"},body:JSON.stringify({deviceToken:d.token,subscription:subscription.toJSON(),...extra}),signal:AbortSignal.timeout(15000)});
 }catch{
   throw Error(navigator.onLine===false?"Estás sin internet. Vuelve a intentarlo cuando tengas conexión.":"El teléfono no pudo conectar con el servicio de avisos. Prueba otra vez con Wi-Fi o con datos móviles.");
 }
 if(r.status===429)throw Error("Espera medio minuto para repetir la prueba.");
 if(!r.ok)throw Error("El servicio de avisos no pudo confirmar la solicitud (código "+r.status+").");
 const receipt=await r.json().catch(()=>null);
 if(receipt?.ok!==true)throw Error("No llegó la confirmación del servicio. Comprueba tu conexión y vuelve a intentarlo.");
}
let queue:Promise<void>=Promise.resolve();
function serial(job:()=>Promise<void>){const run=queue.then(job,job);queue=run.catch(()=>{});return run;}
async function subscription(){return (await prepare()).pushManager.getSubscription();}
export function sync(book:Book,revision:number){return serial(async()=>{
 const d=device();if(!d?.enabled)return;
 const sub=await subscription();if(!sub||Notification.permission!=="granted")throw Error(permissionHelp);
 await post("/sync",d,sub,{times:instants(book),revision});
});}
export async function enable(registration:ServiceWorkerRegistration,book:Book,revision:number){
 if(!possible())throw Error("Abre Cambios Daniel desde su icono en la pantalla de inicio del iPhone.");
 if(Notification.permission==="denied")throw Error(permissionHelp);
 // subscribe() must start synchronously in the button's tap handler on Safari.
 let sub:PushSubscription;
 try{sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey});}
 catch{
   if(Notification.permission==="denied")throw Error(permissionHelp);
   throw Error("El iPhone no terminó el registro de notificaciones. Abre Cambios Daniel desde su icono, con internet, y toca Activar avisos otra vez.");
 }
 await serial(async()=>{
   let d=device();
   if(!d){
     const token=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
     d={token,enabled:false};store(d);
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
