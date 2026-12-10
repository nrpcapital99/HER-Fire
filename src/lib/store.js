// Data layer. Same API for both modes, so pages do not change:
//   readDb()            -> live { users, clients, links, responses }
//   update(fn)          -> fn mutates the db copy; changes are saved and every view refreshes
//   startSync(...)      -> (Firebase only) keeps the copy in step with Firestore
// Local mode (no Firebase key) keeps everything in localStorage.
import { planWithEdits } from "./fieldPermissions";
import { FIREBASE_READY, db } from "./firebase";
import {
  collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, query, where,
} from "firebase/firestore";

export const DB_CHANGE_EVENT = "her-db";
const COLS = ["users", "clients", "links", "responses"];
const emit = () => window.dispatchEvent(new Event(DB_CHANGE_EVENT));
const fail = (e) => {
  console.error(e);
  window.dispatchEvent(new CustomEvent("her-error", { detail: e.message || String(e) }));
};

/* ---------------- local stand-in ---------------- */
const KEY = "her.suite.v1";
function seed() {
  return {
    users: [
      { id: "adm1", name: "Admin", role: "admin", password: "admin123" },
      { id: "rm1", name: "RM One", role: "rm", password: "rm123" },
      { id: "rm2", name: "RM Two", role: "rm", password: "rm123" },
    ],
    clients: [
      { id: "c1", name: "ABC Family", email: "", rmId: "rm1", data: null },
      { id: "c2", name: "Sharma Household", email: "", rmId: "rm2", data: null },
    ],
    links: [],
    responses: [],
  };
}
function localRead() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (v && Array.isArray(v.users)) {
      if (!Array.isArray(v.responses)) v.responses = [];
      return v;
    }
  } catch (e) {
    /* fall through to seed */
  }
  const s = seed();
  localStorage.setItem(KEY, JSON.stringify(s));
  return s;
}

/* ---------------- Firebase copy ---------------- */
let cache = { users: [], clients: [], links: [], responses: [] };
let unsubs = [];
const clone = (x) => JSON.parse(JSON.stringify(x));
const keyOf = (col, item) => (col === "links" ? item.token : item.id);

// Firestore cannot store nested arrays, so planner data is stored as JSON text.
function encode(item) {
  const o = { ...item };
  if ("data" in o) { o.dataJson = o.data == null ? null : JSON.stringify(o.data); delete o.data; }
  if ("snapshot" in o) { o.snapshotJson = o.snapshot == null ? null : JSON.stringify(o.snapshot); delete o.snapshot; }
  return o;
}
function decode(col, id, raw) {
  const o = { ...raw };
  if ("dataJson" in o || o.fieldEdits) {
    o.data = planWithEdits(o.dataJson ? JSON.parse(o.dataJson) : null, o.name, o.fieldEdits);
    delete o.dataJson;
    delete o.fieldEdits;
  }
  if ("snapshotJson" in o) { o.snapshot = o.snapshotJson ? JSON.parse(o.snapshotJson) : null; delete o.snapshotJson; }
  if (col === "links") o.token = id; else o.id = id;
  return o;
}

function writeDiff(before, after) {
  for (const col of COLS) {
    const b = new Map(before[col].map((i) => [keyOf(col, i), i]));
    const a = new Map(after[col].map((i) => [keyOf(col, i), i]));
    for (const id of b.keys()) {
      if (!a.has(id)) deleteDoc(doc(db, col, id)).catch(fail);
    }
    for (const [id, item] of a) {
      const old = b.get(id);
      const eNew = encode(item);
      if (!old) {
        setDoc(doc(db, col, id), eNew).catch(fail);
        continue;
      }
      const eOld = encode(old);
      const changes = {};
      for (const k of new Set([...Object.keys(eOld), ...Object.keys(eNew)])) {
        if (JSON.stringify(eOld[k]) !== JSON.stringify(eNew[k])) changes[k] = eNew[k] === undefined ? null : eNew[k];
      }
      if (Object.keys(changes).length) updateDoc(doc(db, col, id), changes).catch(fail);
    }
  }
}

function setSlice(col, items) {
  cache = { ...cache, [col]: items };
  emit();
}

/* ---------------- public API ---------------- */
export function readDb() {
  return FIREBASE_READY ? cache : localRead();
}

export function update(fn) {
  if (FIREBASE_READY) {
    const before = cache;
    const next = clone(before);
    const out = fn(next);
    writeDiff(before, next);
    cache = next;
    emit();
    return out;
  }
  const db2 = localRead();
  const out = fn(db2);
  localStorage.setItem(KEY, JSON.stringify(db2));
  emit();
  return out;
}

// Every login is an RM: its own user record, its own clients, its own links and responses.
export function startSync({ email }) {
  stopSync();
  const waits = [];
  const listen = (ref, onSnap) => {
    let done;
    waits.push(new Promise((res) => (done = res)));
    unsubs.push(
      onSnapshot(
        ref,
        (snap) => { onSnap(snap); done(); },
        (e) => { fail(e); done(); },
      ),
    );
  };
  const map = (col) => (s) => setSlice(col, s.docs.map((d) => decode(col, d.id, d.data())));
  listen(doc(db, "users", email), (s) => setSlice("users", s.exists() ? [decode("users", s.id, s.data())] : []));
  listen(query(collection(db, "clients"), where("rmId", "==", email)), map("clients"));
  listen(query(collection(db, "responses"), where("rmId", "==", email)), map("responses"));
  listen(query(collection(db, "links"), where("createdBy", "==", email)), map("links"));
  return Promise.all(waits);
}

// Share viewers watch one link by its token. Returns an unsubscribe function.
export function watchLink(token, onFirst) {
  let first = true;
  return onSnapshot(
    doc(db, "links", token),
    (s) => {
      const others = cache.links.filter((l) => l.token !== token);
      cache = { ...cache, links: s.exists() ? [...others, decode("links", s.id, s.data())] : others };
      emit();
      if (first) { first = false; onFirst && onFirst(); }
    },
    () => {
      setSlice("links", cache.links.filter((link) => link.token !== token));
      onFirst && onFirst();
    },
  );
}

export function stopSync() {
  unsubs.forEach((u) => u());
  unsubs = [];
  cache = { users: [], clients: [], links: [], responses: [] };
  emit();
}
