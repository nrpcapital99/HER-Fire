// Sign-in. Google sign-in (Firebase Auth) when the key is present; the local
// stand-in otherwise. A Google account only gets in if its email has a users/{email} record.
import {
  GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, signOut, onAuthStateChanged, signInAnonymously,
} from "firebase/auth";
import { getDoc, doc } from "firebase/firestore";
import { FIREBASE_READY, auth, db } from "./firebase";
import { readDb, startSync, stopSync, DB_CHANGE_EVENT } from "./store";

const KEY = "her.session";
const emitChange = () => window.dispatchEvent(new Event(DB_CHANGE_EVENT));

/* ---- local stand-in ---- */
export function login(userId, password) {
  const id = String(userId || "").trim();
  const u = readDb().users.find((x) => x.id === id);
  if (!u || u.password !== password) return { error: "Wrong ID or password." };
  localStorage.setItem(KEY, u.id);
  emitChange();
  return { user: u };
}

/* ---- Google (Firebase) ---- */
export async function googleSignIn() {
  await signInWithPopup(auth, new GoogleAuthProvider());
}

// Email and password sign-in (used for the admin account). The account must exist
// in Firebase Authentication, and its email must have a users/{email} record.
export async function emailSignIn(email, password) {
  await signInWithEmailAndPassword(auth, String(email || "").trim(), password);
}

// Share viewers are signed in anonymously so the PDF counter can be updated.
// Staff sessions are never replaced.
let anonymousSignIn;
export async function ensureAnonymous() {
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser;
  anonymousSignIn ??= signInAnonymously(auth)
    .then(({ user }) => user)
    .finally(() => { anonymousSignIn = undefined; });
  return anonymousSignIn;
}

// Calls onChange with { status: 'signed-out' | 'denied' | 'ready', role, email }.
export function watchAuth(onChange) {
  return onAuthStateChanged(auth, async (user) => {
    if (!user || user.isAnonymous) {
      stopSync();
      return onChange({ status: "signed-out" });
    }
    const email = (user.email || "").toLowerCase();
    const snap = await getDoc(doc(db, "users", email));
    if (!snap.exists()) {
      await signOut(auth);
      return onChange({ status: "denied", email });
    }
    await startSync({ email });
    onChange({ status: "ready", role: "rm", email });
  });
}

export async function logout() {
  if (FIREBASE_READY) {
    await signOut(auth);
    return;
  }
  localStorage.removeItem(KEY);
  emitChange();
}

/* ---- shared ---- */
export function currentUser() {
  if (FIREBASE_READY) {
    const email = (auth.currentUser && auth.currentUser.email || "").toLowerCase();
    if (!email) return null;
    return readDb().users.find((u) => u.id === email) || null;
  }
  const id = localStorage.getItem(KEY);
  if (!id) return null;
  return readDb().users.find((u) => u.id === id) || null;
}

// Every login is an RM. It sees only the clients assigned to it.
export function canSee(user, client) {
  return !!user && !!client && client.rmId === user.id;
}
