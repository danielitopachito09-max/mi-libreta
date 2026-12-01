import config from "../../nube/servicio.json";
import {isProtectedBackup, makeBackup, openProtectedBackup, type Session, verifyRecoveryCode, type ProtectedBackup} from "./vault";
import {bookSchema,type Book} from "./ledger";
const maxBytes = 8 * 1024 * 1024;
const validVersion = (value:string|null) => !!value && /^"[0-9a-f-]{36}"$/.test(value);
const base = config.url as string|null;
export const cloudAvailable = !!base && /^https:\/\/copia-cambios-daniel\.[a-z0-9-]+\.workers\.dev$/.test(base);
export class SetupRequired extends Error {}
class CloudConflict extends Error {}
async function hash(value:string) {
  const bytes = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function cloudIdentity(code:string) {
  const key = code.toUpperCase().replace(/[\s-]/g,"");
  if (!/^[A-F0-9]{32}$/.test(key)) throw Error("Escribe los ocho grupos de tu clave de recuperación.");
  const auth = await hash("Cambios Daniel / acceso a copia / v1 / "+key);
  return {auth,marker:"copia-daniel:"+await hash("registro-local/"+auth)};
}
export type CloudIdentity = Awaited<ReturnType<typeof cloudIdentity>>;
export type Stamp = {version:string;date:string};
export function readStamp(id:CloudIdentity):Stamp|null {
  try {
    const stamp = JSON.parse(localStorage.getItem(id.marker) || "null");
    return stamp && validVersion(stamp.version) ? stamp : null;
  } catch {return null;}
}
export function rememberStamp(id:CloudIdentity,stamp:Stamp) {
  try {localStorage.setItem(id.marker,JSON.stringify(stamp));} catch { /* Cloud copy is already durable. */ }
}
function stampFrom(response:Response):Stamp {
  const version = response.headers.get("ETag"), date = response.headers.get("Last-Modified");
  if (!validVersion(version) || !date || !Number.isFinite(Date.parse(date))) throw Error("El servicio no confirmó la versión de la copia.");
  return {version:version!,date};
}
async function request(id:CloudIdentity, method:"GET"|"PUT", headers:Record<string,string>, body?:string) {
  if (!cloudAvailable) throw Error("La copia en Cloudflare aún no está disponible.");
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),45000);
  try {
    const response=await fetch(base+"/copia",{method,headers:{Authorization:"Bearer "+id.auth,...headers},body,
      signal:controller.signal,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",redirect:"error"});
    if (response.status===428) throw new SetupRequired("Para la primera copia, escribe el código de activación.");
    if (response.status===404) throw Error("No se encontró una copia para esta clave de recuperación.");
    if (response.status===412) throw new CloudConflict("Hay una versión distinta en la nube. Descarga tu libreta en Archivos antes de revisar la copia de Cloudflare.");
    if (response.status===413) throw Error("La copia supera 8 MB. Puedes descargarla en Archivos.");
    if (!response.ok) throw Error("Cloudflare no pudo completar la operación. Inténtalo de nuevo.");
    const stamp=stampFrom(response);
    if(method==="PUT") return {stamp,data:null};
    const data:unknown=await response.json();
    if (!isProtectedBackup(data)) throw Error("La copia recibida no es válida.");
    return {stamp,data};
  } catch (error) {
    if (error instanceof TypeError || (error instanceof Error && error.name==="AbortError"))
      throw Error("No se pudo confirmar la conexión con Cloudflare. Revisa tu conexión y vuelve a intentar.");
    throw error;
  } finally {clearTimeout(timer);}
}
export async function uploadCopy(book:Book,session:Session,code:string,activation:string,checkCurrent:()=>Promise<void>) {
  await verifyRecoveryCode(session,code);
  const id=await cloudIdentity(code), previous=readStamp(id);
  const copy=await makeBackup(book,session);
  if (!isProtectedBackup(copy)) throw Error("Activa el PIN antes de guardar una copia en la nube.");
  const body=JSON.stringify(copy);
  if (body.length>maxBytes) throw Error("La copia supera 8 MB. Puedes descargarla en Archivos.");
  const headers:Record<string,string>={"Content-Type":"application/json"};
  if (previous) headers["If-Match"]=previous.version;
  else headers["If-None-Match"]="*";
  if (activation) headers["X-Activacion"]=activation.trim();
  await checkCurrent();
  let stamp:Stamp;
  try {
    stamp=(await request(id,"PUT",headers,body)).stamp;
  } catch(error) {
    if (!(error instanceof CloudConflict)) throw error;
    // A previous upload can commit even if the phone loses its response.
    const remote=await downloadCopy(code);
    const recovered=await openProtectedBackup(remote.copy,code);
    if(JSON.stringify(recovered)!==JSON.stringify(bookSchema.parse(book))) throw error;
    stamp=remote.stamp;
  }
  rememberStamp(id,stamp);
  return stamp;
}
export async function downloadCopy(code:string) {
  const id=await cloudIdentity(code);
  const result=await request(id,"GET",{});
  return {id,stamp:result.stamp,copy:result.data as ProtectedBackup};
}
