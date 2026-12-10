// Client details form: check the answers, then save one document per submission
// in the "responses" collection (Firestore) or the local stand-in.
import { addDoc, collection } from "firebase/firestore";
import { FIREBASE_READY, db } from "./firebase";
import { update } from "./store";
import { RESPONSE_FORM } from "../config/responseForm";

export function validateResponse(values) {
  const answers = {};
  for (const q of RESPONSE_FORM.questions) {
    const raw = String(values[q.id] ?? "").trim();
    if (!raw) {
      if (q.required) return { error: `Please answer: ${q.label}` };
      continue;
    }
    if (q.type === "number") {
      if (isNaN(Number(raw))) return { error: `${q.label} must be a number.` };
      answers[q.id] = Number(raw);
    } else if (q.type === "email") {
      if (!/^\S+@\S+\.\S+$/.test(raw)) return { error: `${q.label} must be a valid email.` };
      answers[q.id] = raw;
    } else if (q.type === "select") {
      if (!q.options.includes(raw)) return { error: `Choose a valid option for: ${q.label}` };
      answers[q.id] = raw;
    } else {
      answers[q.id] = raw;
    }
  }
  return { answers };
}

// link: the share link the form was opened from. It holds the client and RM ids.
export async function submitResponse(link, answers) {
  const rec = {
    linkToken: link.token,
    clientId: link.clientId,
    rmId: link.rmId || "",
    submittedAt: Date.now(),
    answers,
  };
  if (FIREBASE_READY) {
    await addDoc(collection(db, "responses"), rec);
    return;
  }
  update((d) => {
    d.responses.push({ id: "r" + Date.now() + Math.random().toString(36).slice(2, 7), ...rec });
  });
}
