import { useState } from "react";
import { RESPONSE_FORM } from "../config/responseForm";
import { validateResponse, submitResponse } from "../lib/responses";

function Field({ q, value, onChange }) {
  if (q.type === "textarea") {
    return <textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} />;
  }
  if (q.type === "select") {
    return (
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose…</option>
        {q.options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }
  const type = q.type === "number" ? "number" : q.type === "email" ? "email" : "text";
  return <input type={type} value={value} onChange={(e) => onChange(e.target.value)} />;
}

// Shown on the shared link. Saves one response, then shows the thank-you message.
export default function ResponseForm({ link, onDone }) {
  const [vals, setVals] = useState({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const r = validateResponse(vals);
    if (r.error) return setErr(r.error);
    setBusy(true);
    setErr("");
    try {
      await submitResponse(link, r.answers);
      setSent(true);
    } catch (ex) {
      setErr("Could not send: " + ex.message);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div>
        <p>{RESPONSE_FORM.thanks}</p>
        <div className="row end"><button className="primary" onClick={onDone}>Close</button></div>
      </div>
    );
  }

  return (
    <form onSubmit={submit}>
      <h3>{RESPONSE_FORM.title}</h3>
      <p className="muted small">{RESPONSE_FORM.intro}</p>
      {RESPONSE_FORM.questions.map((q) => (
        <label key={q.id}>
          {q.label}{q.required ? " *" : ""}
          <Field q={q} value={vals[q.id] ?? ""} onChange={(v) => setVals({ ...vals, [q.id]: v })} />
        </label>
      ))}
      {err && <div className="err">{err}</div>}
      <div className="row end">
        <button type="button" onClick={onDone}>Cancel</button>
        <button className="primary" type="submit" disabled={busy}>{busy ? "Sending…" : "Send details"}</button>
      </div>
    </form>
  );
}
