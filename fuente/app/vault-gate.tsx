import {useEffect, useRef, useState, type FormEvent} from "react";
import {flushSync} from "react-dom";
import Home from "./page";
import type {RestoreCloud} from "./cloud-backup";
import {bookSchema} from "../lib/ledger";
import {ChangedBook, readRecord, replaceRecord} from "../lib/storage";
import {createRecoveryCode, createSession, decryptBook, encryptBook, resetVaultPIN, unlockVault, type Session} from "../lib/vault";

type View = "checking" | "open" | "setup" | "locked" | "recover" | "error";
const noticeKey = "cambios-daniel:bloqueo:" + new URL("./", location.href).pathname;

function PinInput({label, value, change, creating=false}: {
  label: string; value: string; change:(s:string)=>void; creating?:boolean;
}) {
  return <label className="field"><span>{label}</span>
    <input type="password" inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} required
      autoComplete={creating ? "new-password" : "current-password"} placeholder="6 números" value={value}
      onChange={event => change(event.target.value.replace(/\D/g,"").slice(0,6))}/>
  </label>;
}
function SecurityForm({view, submit, switchTo}: {
  view:"locked"|"setup"|"recover";
  submit:(pin:string,code:string)=>Promise<void>;
  switchTo:(view:View)=>void;
}) {
  const creating = view !== "locked";
  const [pin,setPin] = useState(""), [repeat,setRepeat] = useState("");
  const [code,setCode] = useState(() => view === "setup" ? createRecoveryCode() : "");
  const [proof,setProof] = useState(""), [showProof,setShowProof] = useState(false);
  const [error,setError] = useState(""), [busy,setBusy] = useState(false);
  const submitting = useRef(false);
  async function send(event:FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    setError("");
    if (creating && pin !== repeat) {setError("Los PIN no coinciden. Escribe el mismo dos veces.");return;}
    if (view === "setup" && !showProof) {setShowProof(true);return;}
    if (view === "setup" && proof.trim().toUpperCase() !== code.slice(-4)) {setError("Comprueba el último grupo de tu clave.");return;}
    submitting.current=true;setBusy(true);
    try { await submit(pin,code); }
    catch (err) {
      setError(err instanceof ChangedBook ? "La libreta cambió. Cierra y vuelve a abrir para intentarlo de nuevo."
        : view === "locked" ? "No se pudo abrir. Comprueba el PIN e inténtalo de nuevo."
        : view === "recover" ? "No se pudo cambiar el PIN. Revisa tu clave de recuperación e inténtalo de nuevo."
        : "No se pudo activar el PIN. Vuelve a intentarlo.");
      if(view === "locked") setPin("");
    } finally {submitting.current=false;setBusy(false);}
  }
  return <form onSubmit={send}>
    {view === "setup" && !showProof && <p className="help">Elige un PIN para este dispositivo. Te lo pediremos al abrir la libreta y al regresar de otra app.</p>}
    {view === "locked" && <p className="help">Escribe tu PIN para ver tus movimientos.</p>}
    {view === "recover" && <><p className="help">Usa la clave que guardaste para elegir otro PIN y conservar tus registros.</p>
      <label className="field"><span>Clave de recuperación</span><input required autoComplete="off" spellCheck={false}
        type="password" maxLength={64} value={code} onChange={e=>setCode(e.target.value)}/></label></>}
    {!showProof && <><PinInput label={creating ? "Nuevo PIN" : "PIN"} value={pin} change={setPin} creating={creating}/>
      {creating && <PinInput label="Repite el PIN" value={repeat} change={setRepeat} creating/>}</>}
    {showProof && <><p className="help">Guarda esta clave en un lugar privado. Sirve para recuperar el acceso y abrir tus copias cifradas si cambias de teléfono.</p>
      <code className="recovery-code">{code}</code>
      <label className="field"><span>Escribe el último grupo de 4 caracteres para confirmar que la guardaste</span>
        <input required autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={4} value={proof} onChange={e=>setProof(e.target.value)}/></label></>}
    {error && <p className="alert" role="alert">{error}</p>}
    <button className="primary wide" disabled={busy}>{busy ? "Un momento…" : view === "locked" ? "Desbloquear" :
      view === "recover" ? "Guardar nuevo PIN" : showProof ? "Activar PIN" : "Ver clave de recuperación"}</button>
    <button type="button" className="ghost wide" disabled={busy} onClick={()=>switchTo(view==="locked" ? "recover" : view==="recover" ? "locked" : "open")}>
      {view === "locked" ? "Olvidé mi PIN" : "Volver"}</button>
  </form>;
}
export default function VaultGate() {
  const [view,setView] = useState<View>("checking"), [session,setSession] = useState<Session|null>(null);
  const [pendingFile,setPendingFile] = useState<File|null>(null);
  const fileInput=useRef<HTMLInputElement>(null);
  const guarded = useRef(true), epoch = useRef(0), channel = useRef<BroadcastChannel|null>(null);
  async function inspect() {
    const ticket=++epoch.current;
    setSession(null);setView("checking");
    try {
      const current=await readRecord();
      if(ticket !== epoch.current) return;
      guarded.current=!!current.vault;setView(current.vault ? "locked" : "open");
    } catch {if(ticket===epoch.current) setView("error");}
  }
  function lock() {
    ++epoch.current;
    flushSync(()=>{setSession(null);setView("locked");});
  }
  useEffect(()=>{
    void inspect();
    function conceal() {
      document.documentElement.classList.add("privacy-curtain");
      if(guarded.current) lock();
    }
    function reveal() {
      if (document.hidden) return;
      if(guarded.current) void inspect();
      document.documentElement.classList.remove("privacy-curtain");
    }
    const visibility=()=>document.hidden ? conceal() : reveal();
    const onShow=(event:PageTransitionEvent)=>{if(event.persisted) reveal();};
    const update=()=>{guarded.current=true;lock();void inspect();};
    const onStorage=(event:StorageEvent)=>{if(event.key===noticeKey) update();};
    if("BroadcastChannel" in window) {
      try { channel.current=new BroadcastChannel(noticeKey); channel.current.onmessage=update; } catch {}
    }
    window.addEventListener("storage",onStorage);window.addEventListener("pagehide",conceal);window.addEventListener("pageshow",onShow);
    document.addEventListener("visibilitychange",visibility);
    return ()=>{++epoch.current;channel.current?.close();window.removeEventListener("storage",onStorage);
      window.removeEventListener("pagehide",conceal);window.removeEventListener("pageshow",onShow);document.removeEventListener("visibilitychange",visibility);};
  },[]);
  function announceChange() {
    channel.current?.postMessage("changed");
    try {localStorage.setItem(noticeKey,crypto.randomUUID());} catch {}
  }
  async function submit(pin:string,code:string) {
    const ticket=epoch.current, current=await readRecord();
    if (view === "locked") {
      if (!current.vault) {await inspect();return;}
      const access=await unlockVault(current.vault,pin);
      await decryptBook(access.key,current.vault.payload);
      if(ticket===epoch.current && !document.hidden) {setSession(access);setView("open");}
      return;
    }
    if (view === "setup" && !current.vault) {
      const book=bookSchema.parse(current.book), access=await createSession(pin,code);
      const payload=await encryptBook(access.key,book);
      if(ticket!==epoch.current) return;
      await replaceRecord({vault:{...access.info,payload}},current.revision,null);
    } else if (view === "recover" && current.vault) {
      const access=await resetVaultPIN(current.vault,code,pin);
      await decryptBook(access.key,current.vault.payload);
      if(ticket!==epoch.current) return;
      await replaceRecord({vault:{...access.info,payload:current.vault.payload}},current.revision,current.vault.id);
    } else {await inspect();return;}
    guarded.current=true;setSession(null);setView("locked");announceChange();
  }
  const restoreCloud:RestoreCloud = async (book,code,pin,revision) => {
    const ticket=epoch.current, previousId=session?.info.id ?? null;
    const access=await createSession(pin,code);
    const payload=await encryptBook(access.key,book);
    if (ticket!==epoch.current || document.hidden) throw Error("Abre tu libreta para confirmar la restauración.");
    try {await replaceRecord({vault:{...access.info,payload}},revision,previousId);}
    catch(e){if(e instanceof ChangedBook) throw Error("La libreta cambió. Vuelve a abrirla antes de restaurar."); throw e;}
    guarded.current=true;setSession(null);setView("locked");announceChange();
  };
  const title=view==="setup" ? "Activar PIN" : view==="recover" ? "Recuperar acceso" : view==="locked" ? "Libreta bloqueada" : "Cambios Daniel";
  return <>
    <input hidden type="file" accept=".json,application/json" ref={fileInput} onChange={e=>{
      const file=e.target.files?.[0];e.target.value="";if(file)setPendingFile(file);
    }}/>
    {view==="open" ? <Home session={session} restoreCloud={restoreCloud} onSecurity={()=>session ? lock() : setView("setup")} onCheckLock={inspect}
      pickBackup={()=>fileInput.current?.click()} pendingFile={pendingFile} clearFile={()=>setPendingFile(null)}/> :
      <main className="lock-page"><section className="lock-panel">
        <div className="brand"><img className="brand-icon" src="./icono-192.png?v=3" alt=""/><span>Cambios <b>Daniel</b></span></div>
        <h1>{title}</h1>
        {view === "checking" ? <p role="status">Abriendo tu libreta…</p> : view === "error" ?
          <><p className="help">No se pudo abrir el almacenamiento de este dispositivo.</p><button className="ghost wide" onClick={inspect}>Volver a intentar</button></> :
          <SecurityForm key={view} view={view} submit={submit} switchTo={setView}/>}
      </section></main>}
  </>;
}
