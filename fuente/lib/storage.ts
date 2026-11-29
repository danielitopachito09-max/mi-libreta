import { bookSchema, fresh, type Book } from "./ledger";
import {decryptBook, encryptBook, type Session, type Vault} from "./vault";
type RecordData = {book: Book; vault?: never} | {book?: never; vault: Vault};
type Stored = RecordData & {revision: number};
const locationKey = new URL("./", window.location.href).pathname;
let database: Promise<IDBDatabase> | undefined;

function getDatabase() {
  if (database) return database;
  database = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("mi-libreta:"+locationKey, 4);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("libretas")) db.createObjectStore("libretas");
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); database = undefined; };
      resolve(db);
    };
    request.onerror = () => { database = undefined; reject(request.error); };
  });
  return database;
}

export async function readRecord(): Promise<Stored> {
  const db = await getDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction("libretas").objectStore("libretas").get("principal");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result ?? {revision:0, book:fresh()});
  });
}
export class ChangedBook extends Error {}
export async function readBook(session: Session|null) {
  const current = await readRecord();
  if (!current.vault) return {revision:current.revision, book:bookSchema.parse(current.book)};
  if (session?.info.id !== current.vault.id) throw new ChangedBook();
  return {revision:current.revision, book:await decryptBook(session.key,current.vault.payload)};
}
export async function replaceRecord(data: RecordData, expected: number, previousId: string|null): Promise<number> {
  const db = await getDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("libretas","readwrite");
    const shelf = transaction.objectStore("libretas");
    const request = shelf.get("principal");
    let conflict = false;
    request.onsuccess = () => {
      const current = request.result;
      if ((current?.revision ?? 0) !== expected || (current?.vault?.id ?? null) !== previousId) {
        conflict = true; transaction.abort(); return;
      }
      shelf.put({...data,revision:expected+1}, "principal");
    };
    transaction.oncomplete = () => resolve(expected+1);
    transaction.onabort = () => reject(conflict ? new ChangedBook() : transaction.error);
  });
}
export async function writeBook(book: Book, expected: number, session: Session|null) {
  const data = session ? {vault:{...session.info, payload:await encryptBook(session.key,book)}} : {book};
  return replaceRecord(data, expected, session?.info.id ?? null);
}
