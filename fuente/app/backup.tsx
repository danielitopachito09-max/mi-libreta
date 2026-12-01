import {useEffect, useState} from "react";
import {Download, Upload} from "lucide-react";
import {bookSchema, dateKey, type Book} from "../lib/ledger";
import {isProtectedBackup, makeBackup, openProtectedBackup, isSealedFormat, type Session} from "../lib/vault";

import {CloudBackup, type RestoreCloud} from "./cloud-backup";
import {cloudAvailable} from "../lib/cloud-backup";

export function Backup({book, session, file, pick, busy, save, revision, restoreCloud}: {
  revision:number; restoreCloud:RestoreCloud; book:Book; session:Session|null; file:File|null; pick:()=>void; busy:boolean; save:(book:Book)=>Promise<void>;
}) {
  const [url,setUrl]=useState(""), [message,setMessage]=useState("");
  const [restore,setRestore]=useState<Book|null>(null);
  const [protectedCopy,setProtectedCopy]=useState<Parameters<typeof openProtectedBackup>[0]|null>(null);
  const [code,setCode]=useState(""), [decrypting,setDecrypting]=useState(false);
  useEffect(()=>{
    let alive=true, objectUrl="";
    setUrl("");
    makeBackup(book,session).then(data=>{
      if(!alive)return;
      objectUrl=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));setUrl(objectUrl);
    }).catch(()=>{if(alive)setMessage("No se pudo preparar la copia. Cierra esta ventana y vuelve a intentarlo.");});
    return ()=>{alive=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[book,session]);
  useEffect(()=>{
    let alive=true;setRestore(null);setProtectedCopy(null);setCode("");setMessage("");
    if(file) (async()=>{
      if(file.size>80*1024*1024)throw Error();
      const data=JSON.parse(await file.text());
      if(!alive)return;
      if(isSealedFormat(data?.format)){
        if(!isProtectedBackup(data))throw Error();
        setProtectedCopy(data);return;
      }
      if(!["mi-libreta/1","mi-libreta/2","mi-libreta/3","mi-libreta/4","mi-libreta/5"].includes(data?.format)) throw Error();
      if(data.format!=="mi-libreta/1" && !Array.isArray(data.book?.savings)) throw Error();
      if(["mi-libreta/4","mi-libreta/5"].includes(data.format) && (!Array.isArray(data.book?.bills)||!Array.isArray(data.book?.notes)))throw Error();
      if(["mi-libreta/3","mi-libreta/4","mi-libreta/5"].includes(data.format) && !Array.isArray(data.book?.receivables)) throw Error();
      setRestore(bookSchema.parse(data.book));
    })().catch(()=>{if(alive)setMessage("Elige una copia JSON válida de Cambios Daniel.");});
    return ()=>{alive=false;};
  },[file]);
  async function openCopy(event:React.FormEvent) {
    event.preventDefault();if(!protectedCopy||decrypting)return;
    setDecrypting(true);setMessage("");
    try {setRestore(await openProtectedBackup(protectedCopy,code));setProtectedCopy(null);setCode("");}
    catch {setMessage("No se pudo abrir la copia. Comprueba la clave de recuperación de ese archivo.");}
    finally {setDecrypting(false);}
  }
  return <>
    {cloudAvailable && !file && <CloudBackup book={book} session={session} revision={revision} restore={restoreCloud}/>}
    <p className="help">{session ? "Las nuevas copias están cifradas. Para abrirlas necesitarás tu clave de recuperación." :
      "Guarda una copia en Archivos antes de cambiar de teléfono. Puedes abrir aquí una copia anterior."}</p>
    {url ? <a className="primary wide" href={url} download={"Cambios-Daniel-"+dateKey(new Date())+(session?"-cifrada":"")+".json"}>
      <Download size={17}/>Descargar copia</a> : <button disabled className="primary wide">Preparando copia…</button>}
    <button className="ghost wide" onClick={pick} disabled={busy||decrypting}><Upload size={17}/>Abrir una copia guardada</button>
    {message&&<p className="alert" role="alert">{message}</p>}
    {protectedCopy&&<form onSubmit={openCopy} className="protected-import">
      <label className="field"><span>Clave de recuperación de la copia</span><input type="password" required maxLength={64}
        autoComplete="off" spellCheck={false} value={code} onChange={e=>setCode(e.target.value)}/></label>
      <button className="ghost wide" disabled={decrypting}>{decrypting?"Abriendo…":"Abrir copia cifrada"}</button>
    </form>}
    {restore&&<div className="restore"><p>Esta copia tiene {restore.exchanges.length} cambios, {restore.debts.length} cuentas por pagar, {restore.receivables.length} cuentas por cobrar, {restore.savings.length} aportes de ahorro, {restore.bills.length} pagos mensuales y {restore.notes.length} notas.
      Al restaurarla, reemplazará los datos actuales. {session ? "Se guardará con el PIN de este dispositivo." : "Esta libreta tiene el PIN desactivado."}</p>
      <button disabled={busy} className="ghost" onClick={()=>save(restore)}>Confirmar restauración</button></div>}
  </>;
}
