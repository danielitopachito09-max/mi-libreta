import {bookSchema, type Book} from "./ledger";

type Packet = {iv: string; data: string};
type WrappedKey = Packet & {salt: string};
export type KeyInfo = {id: string; pin: WrappedKey; recovery: WrappedKey};
export type Session = {key: CryptoKey; info: KeyInfo};
export type Vault = KeyInfo & {payload: Packet};
const sealedFormat = "mi-libreta/cifrada/1";
const newSealedFormat = "mi-libreta/cifrada/2";
const agendaFormat = "mi-libreta/cifrada/3";
const receiptSavingsFormat = "mi-libreta/cifrada/4";
export const isSealedFormat = (format:unknown) => format === sealedFormat || format === newSealedFormat || format === agendaFormat || format === receiptSavingsFormat;
const encoder = new TextEncoder();

function encode(bytes: Uint8Array) {
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += 8192) chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  return btoa(chunks.join(""));
}
function decode(value: string) {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}
function random(size: number) { return crypto.getRandomValues(new Uint8Array(size)); }
export function createRecoveryCode() {
  return Array.from(random(16), byte => byte.toString(16).padStart(2,"0")).join("").toUpperCase().match(/.{4}/g)!.join("-");
}
function normalize(secret: string, purpose: "pin" | "recovery") {
  if (purpose === "pin") {
    if (!/^\d{6}$/.test(secret)) throw new Error("El PIN debe tener seis números.");
    return secret;
  }
  const clean = secret.replace(/[\s-]/g,"").toUpperCase();
  if (!/^[0-9A-F]{32}$/.test(clean)) throw new Error("Clave de recuperación incompleta.");
  return clean;
}
function params(iv: Uint8Array, purpose: string) {
  return {name: "AES-GCM", iv, additionalData: encoder.encode("cambios-daniel/v1/" + purpose)};
}
async function seal(key: CryptoKey, bytes: Uint8Array, purpose: string): Promise<Packet> {
  const iv = random(12);
  const data = await crypto.subtle.encrypt(params(iv, purpose), key, bytes);
  return {iv: encode(iv), data: encode(new Uint8Array(data))};
}
async function unseal(key: CryptoKey, packet: Packet, purpose: string) {
  const iv = decode(packet.iv);
  if (iv.length !== 12) throw new Error("Copia inválida.");
  return new Uint8Array(await crypto.subtle.decrypt(params(iv, purpose), key, decode(packet.data)));
}
async function wrappingKey(secret: string, salt: Uint8Array, purpose: "pin"|"recovery") {
  if (salt.length !== 16) throw new Error("Clave inválida.");
  const material = await crypto.subtle.importKey("raw", encoder.encode(normalize(secret, purpose)), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2", salt, iterations:600000, hash:"SHA-256"}, material,
    {name:"AES-GCM", length:256}, false, ["encrypt","decrypt"]);
}
async function wrap(raw: Uint8Array, secret: string, purpose: "pin"|"recovery"): Promise<WrappedKey> {
  const salt = random(16);
  const key = await wrappingKey(secret, salt, purpose);
  return {...await seal(key, raw, purpose), salt: encode(salt)};
}
async function unwrap(secret: string, wrapped: WrappedKey, purpose: "pin"|"recovery") {
  const key = await wrappingKey(secret, decode(wrapped.salt), purpose);
  const raw = await unseal(key, wrapped, purpose);
  if (raw.length !== 32) throw new Error("Clave inválida.");
  return raw;
}
function importKey(raw: Uint8Array) {
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt","decrypt"]);
}
export async function createSession(pin: string, recoveryCode: string): Promise<Session> {
  const raw = random(32);
  try {
    const [key, pinWrap, recovery] = await Promise.all([importKey(raw), wrap(raw,pin,"pin"), wrap(raw,recoveryCode,"recovery")]);
    return {key, info:{id:crypto.randomUUID(), pin:pinWrap, recovery}};
  } finally { raw.fill(0); }
}
export async function unlockVault(vault: Vault, pin: string): Promise<Session> {
  const raw = await unwrap(pin, vault.pin, "pin");
  try { return {key:await importKey(raw), info:{id:vault.id, pin:vault.pin, recovery:vault.recovery}}; }
  finally { raw.fill(0); }
}
export async function resetVaultPIN(vault: Vault, code: string, pin: string): Promise<Session> {
  const raw = await unwrap(code, vault.recovery, "recovery");
  try {
    const [key, updated] = await Promise.all([importKey(raw), wrap(raw,pin,"pin")]);
    return {key, info:{id:crypto.randomUUID(),pin:updated,recovery:vault.recovery}};
  } finally { raw.fill(0); }
}
export function encryptBook(key: CryptoKey, book: Book) {
  return seal(key, encoder.encode(JSON.stringify(book)), "book");
}
export async function decryptBook(key: CryptoKey, payload: Packet) {
  const bytes = await unseal(key,payload,"book");
  try { return bookSchema.parse(JSON.parse(new TextDecoder().decode(bytes))); }
  finally { bytes.fill(0); }
}
export async function verifyRecoveryCode(session: Session, code: string) {
  try {
    const raw = await unwrap(code,session.info.recovery,"recovery");
    raw.fill(0);
  } catch {throw Error("La clave de recuperación no corresponde a esta libreta.");}
}
export async function makeBackup(book: Book, session: Session|null) {
  const agenda = book.notes.length || book.bills.length || [...book.debts,...book.receivables].some(a=>a.reminder);
  const hasReceivables = book.receivables.length > 0;
  if (book.savings.some(deposit=>deposit.receipt)) {
    if (!session) return {format:"mi-libreta/5",book};
    return {format:receiptSavingsFormat,recovery:session.info.recovery,payload:await encryptBook(session.key,book)};
  }
  if (!session) return {format:agenda ? "mi-libreta/4" : hasReceivables ? "mi-libreta/3" : "mi-libreta/2",book};
  return {format:agenda ? agendaFormat : hasReceivables ? newSealedFormat : sealedFormat, recovery:session.info.recovery, payload:await encryptBook(session.key,book)};
}
export type ProtectedBackup = {format: string; recovery: WrappedKey; payload: Packet};
export function isProtectedBackup(value: any): value is ProtectedBackup {
  return isSealedFormat(value?.format) && typeof value.recovery?.salt === "string" && value.recovery.salt.length === 24
    && typeof value.recovery.iv === "string" && value.recovery.iv.length === 16
    && typeof value.recovery.data === "string" && value.recovery.data.length === 64
    && typeof value.payload?.iv === "string" && value.payload.iv.length === 16 && typeof value.payload.data === "string";
}
export async function openProtectedBackup(backup: ProtectedBackup, code: string) {
  const raw = await unwrap(code,backup.recovery,"recovery");
  try { return await decryptBook(await importKey(raw),backup.payload); }
  finally { raw.fill(0); }
}
