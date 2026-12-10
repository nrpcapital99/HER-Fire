import { useEffect, useState } from "react";
import { readDb, DB_CHANGE_EVENT } from "./lib/store";
import { FIREBASE_READY } from "./lib/firebase";
import { watchAuth } from "./lib/auth";

// Returns the live db and re-renders whenever it changes (this tab or another tab).
export function useDb() {
  const [db, setDb] = useState(readDb);
  useEffect(() => {
    const refresh = () => setDb(readDb());
    window.addEventListener(DB_CHANGE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    refresh();
    return () => {
      window.removeEventListener(DB_CHANGE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return db;
}

// Sign-in state for the whole app. Local mode is ready at once.
// Firebase mode: "loading" until Google sign-in and the data sync are ready.
export function useBoot() {
  const [state, setState] = useState(() =>
    FIREBASE_READY ? { status: "loading" } : { status: "local" },
  );
  useEffect(() => {
    if (!FIREBASE_READY) return undefined;
    return watchAuth(setState);
  }, []);
  return state;
}

// Ticks once a second so countdowns stay exact.
export function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}
