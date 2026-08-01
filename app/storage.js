// storage.js
// IndexedDB persistence layer for BOOK OS.
// Primary store — NOT localStorage (capacity, large text, reliability).
// Every write is wrapped so that a failure is surfaced, never swallowed
// (OPERATING_RULES.md #8).

import { makeId } from './schema.js';

const DB_NAME = 'book-os';
const DB_VERSION = 1;
const STORE = 'records';

let _dbPromise = null;

export function openDB() {
  if (_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) {
      reject(new Error('このブラウザはIndexedDBに対応していません。'));
      return;
    }
    let req;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (e) {
      reject(new Error('IndexedDBを開けませんでした: ' + e.message));
      return;
    }
    req.onupgradeneeded = (ev) => {
      const db = ev.target.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const os = db.createObjectStore(STORE, { keyPath: 'id' });
        os.createIndex('created_at', 'created_at', { unique: false });
        os.createIndex('status', 'status', { unique: false });
        os.createIndex('project', 'project', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(new Error('IndexedDBの初期化に失敗しました: ' + errMsg(req.error)));
    req.onblocked = () =>
      reject(new Error('IndexedDBがブロックされました（他のタブを閉じてください）。'));
  });
  return _dbPromise;
}

function errMsg(err) {
  return err && err.message ? err.message : String(err);
}

function tx(db, mode) {
  const t = db.transaction(STORE, mode);
  return { t, store: t.objectStore(STORE) };
}

// Wrap an IDBRequest in a promise with a descriptive error.
function reqToPromise(req, context) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(new Error(`${context}に失敗しました: ` + errMsg(req.error)));
  });
}

// ---- Public API -----------------------------------------------------------

// Assign a per-day sequential id, then persist. Returns the stored record.
export async function saveNew(record) {
  const db = await openDB();
  const created = new Date(record.created_at);
  const seq = await nextSequence(db, created);
  record.id = makeId(created, seq);
  return putRecord(record);
}

async function nextSequence(db, date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const prefix = `record-${y}${m}${day}-`;
  const all = await getAll();
  let max = 0;
  for (const r of all) {
    if (r.id && r.id.startsWith(prefix)) {
      const n = parseInt(r.id.slice(prefix.length), 10);
      if (!isNaN(n) && n > max) max = n;
    }
  }
  return max + 1;
}

export async function putRecord(record) {
  const db = await openDB();
  const { t, store } = tx(db, 'readwrite');
  const p = reqToPromise(store.put(record), '保存');
  await txDone(t, '保存');
  await p;
  return record;
}

export async function getRecord(id) {
  const db = await openDB();
  const { store } = tx(db, 'readonly');
  return reqToPromise(store.get(id), '記録の読み込み');
}

export async function getAll() {
  const db = await openDB();
  const { store } = tx(db, 'readonly');
  const res = await reqToPromise(store.getAll(), '一覧の読み込み');
  return res || [];
}

export async function hardDelete(id) {
  const db = await openDB();
  const { t, store } = tx(db, 'readwrite');
  const p = reqToPromise(store.delete(id), '削除');
  await txDone(t, '削除');
  await p;
}

export async function clearAll() {
  const db = await openDB();
  const { t, store } = tx(db, 'readwrite');
  const p = reqToPromise(store.clear(), '全消去');
  await txDone(t, '全消去');
  await p;
}

export async function count() {
  const db = await openDB();
  const { store } = tx(db, 'readonly');
  return reqToPromise(store.count(), '件数の取得');
}

function txDone(t, context) {
  return new Promise((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onabort = () =>
      reject(new Error(`${context}のトランザクションが中断されました: ` + errMsg(t.error)));
    t.onerror = () =>
      reject(new Error(`${context}のトランザクションでエラー: ` + errMsg(t.error)));
  });
}

// Rough estimate of storage usage, if the browser exposes it.
export async function estimateUsage() {
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const { usage, quota } = await navigator.storage.estimate();
      return { usage, quota };
    }
  } catch (_) {}
  return null;
}
