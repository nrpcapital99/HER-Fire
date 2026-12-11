import { doc, getDocFromServer, runTransaction, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { FIREBASE_READY, db } from "./firebase";
import { planWithEdits, selectedEdits } from "./fieldPermissions";
import { readDb, update } from "./store";

export function shareUrl(token) {
  const origin = import.meta.env.VITE_INVITATION_ORIGIN;
  const base = FIREBASE_READY && origin ? new URL("/", origin) : window.location.href;
  return new URL(`#/s/${token}`, base).href;
}

function makeLink(client, options, batchId = null, now = Date.now()) {
  const { createdBy, expiresHours, maxPdfs, editable } = options;
  if (options.expiresAt != null && (!Number.isFinite(options.expiresAt) || options.expiresAt <= now)) throw new Error("Choose a future expiry date and time.");
  return {
    token: crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", ""),
    clientId: client.id, rmId: client.rmId, clientName: client.name, email: client.email || "",
    createdBy, createdAt: now, batchId, live: true, collectResponses: true, editable,
    advisorName: options.advisorName || "her Capital",
    expiresAt: options.expiresAt ?? (expiresHours ? now + expiresHours * 3600000 : null),
    maxPdfs: maxPdfs ?? null, pdfCount: 0, revoked: false,
  };
}

export async function createLink(options) {
  const client = readDb().clients.find((c) => c.id === options.clientId);
  if (!client) throw new Error("Client not found.");
  const link = makeLink(client, options);
  if (FIREBASE_READY) {
    const batch = writeBatch(db);
    if (options.clientData) batch.update(doc(db, "clients", client.id), { dataJson: JSON.stringify(options.clientData) });
    batch.set(doc(db, "links", link.token), link);
    await batch.commit();
  } else {
    update((data) => {
      if (options.clientData) data.clients.find((c) => c.id === client.id).data = options.clientData;
      data.links.push(link);
    });
  }
  return link;
}

export async function createBatch(rows, options) {
  const batchId = crypto.randomUUID();
  const now = Date.now();
  const clients = rows.map(({ name, email }) => ({
    id: crypto.randomUUID(), name, email, rmId: options.createdBy, dataJson: null,
  }));
  const links = clients.map((client) => makeLink(client, options, batchId, now));
  if (FIREBASE_READY) {
    const batch = writeBatch(db);
    batch.set(doc(db, "batches", batchId), { createdBy: options.createdBy, createdAt: now, revoked: false });
    for (const client of clients) batch.set(doc(db, "clients", client.id), client);
    for (const link of links) batch.set(doc(db, "links", link.token), link);
    await batch.commit();
  } else {
    update((data) => {
      data.clients.push(...clients);
      data.links.push(...links);
    });
  }
  return batchId;
}

export function linkStatus(link, now = Date.now()) {
  if (!link) return { ok: false, reason: "This link is unavailable." };
  if (link.revoked || link.batchRevoked) return { ok: false, reason: "This link has been revoked." };
  if (link.expiresAt != null && now >= link.expiresAt) return { ok: false, reason: "This link has expired." };
  if (link.maxPdfs > 0 && link.pdfCount >= link.maxPdfs) return { ok: false, reason: "This link closed after its last allowed PDF." };
  return { ok: true };
}

export async function consumePdf(token) {
  function increment(link) {
    const status = linkStatus(link);
    if (!status.ok) throw new Error(status.reason);
    if (link.maxPdfs != null && link.pdfCount >= link.maxPdfs) throw new Error("PDF allowance reached.");
    return link.pdfCount + 1;
  }
  if (FIREBASE_READY) {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, "links", token);
      const snapshot = await tx.get(ref);
      tx.update(ref, { pdfCount: increment(snapshot.data()) });
    });
  } else {
    update((data) => {
      const link = data.links.find((item) => item.token === token);
      link.pdfCount = increment(link);
    });
  }
}

export async function revokeLink(token) {
  if (FIREBASE_READY) return updateDoc(doc(db, "links", token), { revoked: true });
  update((data) => { data.links.find((link) => link.token === token).revoked = true; });
}

export async function revokeBatch(id) {
  if (FIREBASE_READY) return updateDoc(doc(db, "batches", id), { revoked: true });
  update((data) => {
    for (const link of data.links.filter((link) => link.batchId === id)) link.batchRevoked = true;
  });
}

export async function openSharedPlan(link, uid) {
  const access = doc(db, "clients", link.clientId, "viewers", uid);
  await setDoc(access, { token: link.token });
  const snapshot = await getDocFromServer(doc(db, "clients", link.clientId));
  if (!snapshot.exists()) throw new Error("Client record is unavailable.");
  const { dataJson, name, revision = 0, fieldEdits } = snapshot.data();
  return { data: planWithEdits(dataJson ? JSON.parse(dataJson) : null, name, fieldEdits), name, revision };
}

export async function savePlan(id, data, revision, name, allowedFields) {
  const edits = allowedFields ? selectedEdits(data, allowedFields) : null;
  const changes = edits ? { revision: revision + 1 } : { dataJson: JSON.stringify(data), revision: revision + 1, fieldEdits: {} };
  if (name) changes.name = name;
  if (FIREBASE_READY) {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, "clients", id);
      const snapshot = await tx.get(ref);
      if (!snapshot.exists() || (snapshot.data().revision ?? 0) !== revision) {
        throw new Error("This plan changed elsewhere. Reopen it to load the latest version.");
      }
      tx.update(ref, edits ? {
        ...changes,
        fieldEdits: { ...snapshot.data().fieldEdits, ...edits },
      } : changes);
    });
  } else {
    update((state) => {
      const client = state.clients.find((item) => item.id === id);
      if ((client.revision ?? 0) !== revision) throw new Error("This plan changed elsewhere. Reopen it to load the latest version.");
      Object.assign(client, {
        data: edits ? planWithEdits(client.data, client.name, { ...client.data?.fieldEdits, ...edits }) : data,
        revision: changes.revision,
      }, name ? { name } : {});
    });
  }
  return changes.revision;
}
