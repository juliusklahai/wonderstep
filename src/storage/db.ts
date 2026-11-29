// Tiny promise wrapper over IndexedDB. Everything is stored on the device;
// the app needs no server or connection to work.
const DB_NAME = 'wondersteps';
const VERSION = 1;
export const STORES = ['profiles', 'progress', 'sessions', 'settings'] as const;
export type StoreName = (typeof STORES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;
let memory: Map<string, Map<string, unknown>> | null = null; // fallback when IndexedDB is unavailable (private mode)

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no indexedDB'));
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function mem(store: StoreName) {
  memory ??= new Map();
  if (!memory.has(store)) memory.set(store, new Map());
  return memory.get(store)!;
}

async function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function get<T>(store: StoreName, key: string): Promise<T | undefined> {
  try { return await tx<T>(store, 'readonly', (s) => s.get(key) as IDBRequest<T>); }
  catch { return mem(store).get(key) as T | undefined; }
}
export async function put<T>(store: StoreName, key: string, value: T): Promise<void> {
  try { await tx(store, 'readwrite', (s) => s.put(value, key)); }
  catch { mem(store).set(key, structuredClone(value)); }
}
export async function del(store: StoreName, key: string): Promise<void> {
  try { await tx(store, 'readwrite', (s) => s.delete(key)); }
  catch { mem(store).delete(key); }
}
export async function all<T>(store: StoreName): Promise<T[]> {
  try { return await tx<T[]>(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>); }
  catch { return [...mem(store).values()] as T[]; }
}
export async function wipe(): Promise<void> {
  for (const s of STORES) {
    try { await tx(s, 'readwrite', (st) => st.clear()); } catch { mem(s).clear(); }
  }
}
/** for tests */
export function _reset() { dbPromise = null; memory = null; }
