import {useRef,useState} from "react";
import {CloudDownload,CloudUpload} from "lucide-react";
import {type Book} from "../lib/ledger";
import {openProtectedBackup,type Session} from "../lib/vault";
import {readRecord} from "../lib/storage";
import {downloadCopy,rememberStamp,SetupRequired,uploadCopy,type CloudIdentity,type Stamp} from "../lib/cloud-backup";

export type RestoreCloud=(book:Book,code:string,pin:string,revision:number)=>Promise<void>;
type Preview={book:Book; stamp:Stamp; id:CloudIdentity};
const localTime=(date:string)=>new Date(date).toLocaleString("es-VE",{dateStyle:"short",timeStyle:"short"});

export function CloudBackup({book,session,revision,restore}:{
  book:Book;session:Session|null;revision:number;restore:RestoreCloud;
}) {
  const [mode,setMode]=useState<"save"|"recover"|null>(null),[code,setCode]=useState("");
  const [setup,setSetup]=useState(false),[activation,setActivation]=useState("");
  const [preview,setPreview]=useState<Preview|null>(null),[pin,setPin]=useState(""),[repeat,setRepeat]=useState("");
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
  const running=useRef(false);
  function choose(next:typeof mode) {
    setCode("");setActivation("");setSetup(false);setPreview(null);setPin("");setRepeat("");setError("");setMessage("");setMode(next);
  }
  async function submit(event:React.FormEvent) {
    event.preventDefault();
    if (running.current) return;
    running.current=true;setBusy(true);setError("");
    try {
      if (mode==="save" && session) {
        const stamp=await uploadCopy(book,session,code,activation,async()=>{
          const record=await readRecord();
          if (document.hidden || record.revision!==revision || record.vault?.id!==session.info.id)
            throw Error("La libreta cambió. Ábrela otra vez antes de guardar la copia.");
        });
        choose(null);setMessage("Copia guardada en Cloudflare el "+localTime(stamp.date)+".");
      } else if (mode==="recover" && !preview) {
        const {id,stamp,copy}=await downloadCopy(code);
        const restored=await openProtectedBackup(copy,code).catch(()=>{throw Error("No se pudo descifrar la copia con esta clave.");});
        setPreview({book:restored,stamp,id});
      } else if (mode==="recover" && preview) {
        if (pin!==repeat) throw Error("Los dos PIN deben coincidir.");
        await restore(preview.book,code,pin,revision);
        rememberStamp(preview.id,preview.stamp);
      }
    } catch (reason) {
      if (reason instanceof SetupRequired) setSetup(true);
      setError(reason instanceof Error ? reason.message : "No se pudo completar la operación.");
    } finally {running.current=false;setBusy(false);}
  }
  return <section className="cloud-backup" aria-label="Copia en Cloudflare">
    <h3>Copia en Cloudflare</h3>
    {!mode && <>
      <p className="help">Guarda una copia cifrada para recuperarla en otro teléfono con tu clave.</p>
      {session ? <button type="button" className="primary wide" onClick={()=>choose("save")}><CloudUpload size={17}/>Guardar en Cloudflare</button>
        : <p className="help">Activa tu PIN para subir tu primera copia.</p>}
      <button type="button" className="ghost wide" onClick={()=>choose("recover")}><CloudDownload size={17}/>Recuperar de Cloudflare</button>
    </>}
    {mode && <form onSubmit={submit}>
      {!preview && <label className="field"><span>Clave de recuperación de tu libreta</span>
        <input type="password" required maxLength={64} spellCheck={false} autoComplete="off"
          value={code} onChange={e=>setCode(e.target.value)} placeholder="Los ocho grupos que guardaste"/></label>}
      {mode==="save" && setup && <label className="field"><span>Código de activación de Cloudflare</span>
        <input type="password" required autoComplete="off" spellCheck={false} maxLength={100} value={activation} onChange={e=>setActivation(e.target.value)}/>
        <small>Solo lo necesitas para la primera copia.</small></label>}
      {preview && <div className="restore">
        <strong>Copia del {localTime(preview.stamp.date)}</strong>
        <p>{preview.book.exchanges.length} cambios · {preview.book.debts.length} por pagar · {preview.book.receivables.length} por cobrar · {preview.book.savings.length} aportes · {preview.book.bills.length} pagos mensuales · {preview.book.notes.length} notas.</p>
        <p>Al confirmar, esta copia reemplazará la libreta de este dispositivo. Elige el PIN con el que vas a abrirla. Tu clave de recuperación seguirá sirviendo.</p>
        <label className="field"><span>PIN para este dispositivo</span><input required type="password" autoComplete="new-password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={pin} onChange={e=>setPin(e.target.value)}/></label>
        <label className="field"><span>Repite el PIN de seis dígitos</span><input required type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{6}" maxLength={6} value={repeat} onChange={e=>setRepeat(e.target.value)}/></label>
      </div>}
      {error && <p className="alert" role="alert">{error}</p>}
      <button className="primary wide" disabled={busy}>{busy?"Un momento…":mode==="save"?"Guardar copia cifrada":preview?"Confirmar restauración en este dispositivo":"Ver mi copia"}</button>
      <button type="button" className="ghost wide" disabled={busy} onClick={()=>choose(null)}>Volver</button>
    </form>}
    {message && <p role="status" className="help">{message}</p>}
  </section>;
}
