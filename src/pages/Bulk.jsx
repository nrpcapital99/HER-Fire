import { expirySettings } from "../lib/expiry";
import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { doc, onSnapshot, runTransaction } from "firebase/firestore";
import { readSheet } from "read-excel-file/browser";
import { useDb, useNow } from "../hooks";
import { currentUser } from "../lib/auth";
import { db, FIREBASE_READY } from "../lib/firebase";
import { createBatch, linkStatus, revokeBatch, revokeLink, shareUrl } from "../lib/links";
import { Deadline, EXPIRY_OPTIONS, FieldPermissions } from "../components/LinkSettings";

function csvRows(text) {
  const rows = [];
  let row = [], value = "", quoted = false;
  const input = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n") + "\n";
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted && char === '"' && input[i + 1] === '"') {
      value += char;
      i++;
    } else if (char === '"' && (quoted || !value.trim())) {
      quoted = !quoted;
    } else if (!quoted && (char === "," || char === "\n")) {
      row.push(value);
      value = "";
      if (char === "\n") {
        rows.push(row);
        row = [];
      }
    } else {
      value += char;
    }
  }
  if (quoted) throw new Error("The CSV contains an unclosed quoted cell.");
  return rows;
}

async function readRecipients(file) {
  if (!/\.(xlsx|csv)$/i.test(file.name)) {
    throw new Error("Save the workbook as .xlsx or export it as .csv, then upload it again.");
  }
  const rows = (/\.csv$/i.test(file.name) ? csvRows(await file.text()) : await readSheet(file, 1))
    .map((row) => row.map((cell) => String(cell ?? "").trim()))
    .filter((row) => row.some(Boolean));
  const headers = rows[0] || [];
  const nameCol = headers.findIndex((header) => /name/i.test(header));
  const emailCol = headers.findIndex((header) => /mail/i.test(header));
  const hasHeader = nameCol >= 0 && emailCol >= 0;
  const seen = new Set();
  return rows.slice(hasHeader ? 1 : 0).map((row) => {
    const name = row[hasHeader ? nameCol : 0] || "";
    const email = (row[hasHeader ? emailCol : 1] || "").toLowerCase();
    let error = "";
    if (!name) error = "Name required";
    else if (!/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(email)) error = "Valid email required";
    else if (seen.has(email)) error = "Duplicate email in upload";
    seen.add(email);
    return { name, email, error };
  });
}

async function sendInvitation(link, message, retry = false) {
  const ref = doc(db, "invitationMail", link.token);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) tx.set(ref, { to: [link.email], message, delivery: { state: "PENDING" } });
    else if (retry && snap.data().delivery?.state === "ERROR") tx.update(ref, { message, delivery: { state: "RETRY" } });
  });
}

function Recipient({ link, revoked, now, message }) {
  const [delivery, setDelivery] = useState(FIREBASE_READY ? "Loading" : "Email unavailable");
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!FIREBASE_READY) return undefined;
    return onSnapshot(doc(db, "invitationMail", link.token), (snap) => {
      const state = snap.data()?.delivery?.state;
      setDelivery(snap.exists() ? state || "PENDING" : "Unsent");
      setDetail(snap.data()?.delivery?.error || "");
    }, () => setDelivery("Status unavailable"));
  }, [link.token]);

  async function send() {
    setBusy(true);
    setError("");
    try {
      await sendInvitation(link, message, true);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const status = linkStatus({ ...link, batchRevoked: revoked }, now);
  return <tr>
    <td>{link.clientName}</td><td>{link.email}</td>
    <td><input aria-label={`Personal link for ${link.clientName}`} readOnly value={shareUrl(link.token)} onFocus={(event) => event.target.select()} /></td>
    <td>{link.pdfCount} / {link.maxPdfs ?? "Unlimited"}</td>
    <td>{({ SUCCESS: "Sent", ERROR: "Failed", PENDING: "Queued", PROCESSING: "Sending", RETRY: "Retry queued", CANCELLED: "Cancelled", UNKNOWN: "Delivery unconfirmed" })[delivery] || delivery}
      {detail && <div className="small">{detail}</div>}
      {error && <div role="alert">{error}</div>}</td>
    <td>{status.ok ? <>
      <button disabled={busy || !message || !["ERROR", "Unsent"].includes(delivery)} onClick={send}>{delivery === "ERROR" ? "Retry" : "Send"}</button>
      <button disabled={busy} onClick={() => revokeLink(link.token).catch((e) => setError(e.message))}>Revoke link</button>
    </> : status.reason}</td>
  </tr>;
}

export default function Bulk() {
  const user = currentUser();
  const { links } = useDb();
  const now = useNow();
  const [recipients, setRecipients] = useState([]);
  const [selected, setSelected] = useState("");
  const [remoteRevoked, setRemoteRevoked] = useState(null);
  const [deadline, setDeadline] = useState("");
  const [expiry, setExpiry] = useState("24");
  const [fields, setFields] = useState([]);
  const [allowance, setAllowance] = useState("");
  const [subject, setSubject] = useState("Your personal her FIRE planner");
  const [body, setBody] = useState("Hi {name},\n\nOpen your personal her FIRE planner here:\n{link}\n\nher Capital");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const mine = links.filter((link) => link.createdBy === user?.id && link.batchId);
  const batches = [...new Map(mine.map((link) => [link.batchId, link])).values()].sort((a, b) => b.createdAt - a.createdAt);
  const batchLinks = mine.filter((link) => link.batchId === selected);
  const revoked = FIREBASE_READY ? remoteRevoked !== false : batchLinks.some((link) => link.batchRevoked);
  useEffect(() => {
    setRemoteRevoked(null);
    if (!FIREBASE_READY || !selected || !user) return undefined;
    return onSnapshot(doc(db, "batches", selected), (snap) => setRemoteRevoked(snap.data()?.revoked ?? true),
      () => setRemoteRevoked(true));
  }, [selected, user?.id]);

  if (!user) return <Navigate to="/login" replace />;
  const count = recipients.filter((row) => !row.error).length;

  async function generate(event) {
    event.preventDefault();
    if (!count || count > 200 || count !== recipients.length) return;
    setBusy(true);
    try {
      setSelected(await createBatch(recipients, {
        createdBy: user.id, advisorName: user.name,
        ...expirySettings(expiry, deadline), editable: { fields },
        maxPdfs: allowance === "" ? null : Number(allowance),
      }));
      setRecipients([]);
      setNotice(`Created ${count} blank plans. Review the invitations below.`);
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  function invitation(link) {
    if (!subject.trim() || !body.includes("{link}")) return null;
    return { subject, text: body.replace(/\{name\}|\{link\}/g,
      (key) => key === "{name}" ? link.clientName : shareUrl(link.token)) };
  }

  async function sendBatch() {
    const eligible = batchLinks.filter((link) => linkStatus(link).ok);
    if (!window.confirm(`Queue unsent invitations for the active recipients in this batch?`)) return;
    setBusy(true);
    let failures = 0;
    try {
      for (const link of eligible) {
        try { await sendInvitation(link, invitation(link)); }
        catch { failures++; }
      }
      setNotice(failures ? `${failures} invitations could not be queued. Check the recipient list.` : "Invitations queued. Follow delivery in the recipient list.");
    } finally { setBusy(false); }
  }

  async function revoke() {
    if (!window.confirm("Revoke access for everyone in this batch?")) return;
    try {
      await revokeBatch(selected);
    } catch (error) {
      setNotice(error.message);
    }
  }

  return <div className="bulk-page">
    <Link to="/">Clients</Link>
    <h2>Bulk client invitations</h2>
    <form onSubmit={generate}>
      <section>
        <label>Client list (.xlsx or .csv)<input type="file" accept=".xlsx,.csv" disabled={busy} onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          setRecipients([]);
          try {
            const rows = await readRecipients(file);
            setRecipients(rows);
            setNotice(rows.length ? `${rows.length} recipients to review.` : "The file has no recipients.");
          } catch (error) { setNotice(error.message); }
        }} /></label>
        <p className="muted">Put Name and Email in the first worksheet. Generate links creates new blank client records. Maximum 200 recipients per batch.</p>
        {recipients.length > 0 && <table>
          <thead><tr><th>Name</th><th>Email</th><th>Review</th></tr></thead>
          <tbody>{recipients.map((row, index) => <tr key={index}><td>{row.name}</td><td>{row.email}</td><td>{row.error || "Ready"}</td></tr>)}</tbody>
        </table>}
        <FieldPermissions allowed={fields} onChange={setFields} />
        <div className="row">
          <label>Link expiry<select value={expiry} onChange={(event) => setExpiry(event.target.value)}>
            {EXPIRY_OPTIONS.map(([label, value]) => <option value={value} key={value}>{label}</option>)}
          </select></label>
          {expiry === "custom" && <Deadline value={deadline} onChange={setDeadline} />}
          <label>PDFs per client<input type="number" min="0" max="100000" step="1" value={allowance}
            placeholder="Unlimited" onChange={(event) => setAllowance(event.target.value)} /></label>
          <button className="primary" disabled={busy || !count || count !== recipients.length || count > 200}>Generate links</button>
        </div>
      </section>
    </form>
    <p role="status">{notice}</p>
    <section>
      <h3>Review and send</h3>
      <label>Batch<select value={selected} onChange={(event) => setSelected(event.target.value)}>
        <option value="">Choose a batch</option>
        {batches.map((link) => <option key={link.batchId} value={link.batchId}>{new Date(link.createdAt).toLocaleString()} · {link.batchId.slice(0, 8)}</option>)}
      </select></label>
      {batchLinks.length > 0 && <>
        <p>Expires {batchLinks[0].expiresAt ? new Date(batchLinks[0].expiresAt).toLocaleString() : "never"}</p>
        <label>Subject<input value={subject} onChange={(event) => setSubject(event.target.value)} /></label>
        <label>Invitation message<textarea rows={5} value={body} onChange={(event) => setBody(event.target.value)} /></label>
        {!body.includes("{link}") && <p role="alert">Include {"{link}"} in each invitation.</p>}
        <button className="primary" disabled={busy || revoked || !FIREBASE_READY || !invitation(batchLinks[0])} onClick={sendBatch}>Send unsent invitations</button>
        <button disabled={revoked} onClick={revoke}>Revoke batch</button>
        <table><thead><tr><th>Client</th><th>Email</th><th>Personal link</th><th>PDF usage</th><th>Delivery</th><th>Actions</th></tr></thead>
          <tbody>{batchLinks.map((link) => <Recipient key={link.token} link={link} revoked={revoked} now={now}
            message={invitation(link)} />)}</tbody>
        </table>
      </>}
    </section>
  </div>;
}
