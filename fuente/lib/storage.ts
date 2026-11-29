import { bookSchema, fresh, type Book } from "./ledger";
type Entry = {revision: number; book: Book};
const locationKey = new URL("./", window.location.href).pathname;
let database: Promise<IDBDatabase> | undefined;

function getDatabase() {
  if (database) return database;
  database = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("mi-libreta:"+locationKey, 2);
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

export async function readBook(): Promise<Entry> {
  const db = await getDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction("libretas").objectStore("libretas").get("principal");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      try {
        const current = request.result;
        resolve(current ? {revision:current.revision, book:bookSchema.parse(current.book)} : {revision:0, book:fresh()});
      } catch (error) { reject(error); }
    };
  });
}

export class ChangedBook extends Error {}

export async function writeBook(book:Book, expected:number):Promise<number> {
  const db = await getDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("libretas","readwrite");
    const shelf = transaction.objectStore("libretas");
    const request = shelf.get("principal");
    let conflict = false;
    request.onsuccess = () => {
      if ((request.result?.revision ?? 0) !== expected) { conflict = true; transaction.abort(); return; }
      shelf.put({revision:expected+1, book}, "principal");
    };
    transaction.oncomplete = () => resolve(expected+1);
    transaction.onabort = () => reject(conflict ? new ChangedBook() : transaction.error);
  });
}
