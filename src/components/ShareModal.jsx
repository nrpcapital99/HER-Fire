import { expirySettings } from "../lib/expiry";
import { useState } from "react";
import { captureClient } from "../lib/planner";
import { createLink, shareUrl, savePlan } from "../lib/links";
import { EXPIRY_OPTIONS, LinkSettings } from "./LinkSettings";

// Single-client share. Captures the planner's current inputs, then makes a link.
export default function ShareModal({ client, frame, revision, user, onClose }) {
  const [settings, setSettings] = useState({ expiresHours: "1", maxPdfs: "", fields: [], collectResponses: false });
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function create() {
    setBusy(true);
    setErr("");
    try {
      if (settings.maxPdfs !== "" && !/^\d+$/.test(settings.maxPdfs)) throw new Error("Enter a whole number for the PDF allowance.");
      const expiry = expirySettings(settings.expiresHours, settings.deadline);
      const data = await captureClient(frame.current);
      revision.current = await savePlan(client.id, data, revision.current);
      const link = await createLink({
        clientId: client.id,
        createdBy: user.id,
        ...expiry,
        maxPdfs: settings.maxPdfs === "" ? null : Number(settings.maxPdfs),
        editable: { fields: settings.fields },
        advisorName: user.name,
        collectResponses: settings.collectResponses,
      });
      setUrl(shareUrl(link.token));
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
  }

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Share link · {client.name}</h3>
        {!url && (
          <>
            <LinkSettings value={settings} onChange={setSettings} expiryOptions={EXPIRY_OPTIONS} plan={client.data} />
            {err && <div className="err">{err}</div>}
            <div className="row end">
              <button onClick={onClose}>Cancel</button>
              <button className="primary" disabled={busy} onClick={create}>{busy ? "Creating…" : "Create link"}</button>
            </div>
          </>
        )}
        {url && (
          <>
            <p>Link created. Copy it and send it to the client.</p>
            <input readOnly value={url} onFocus={(e) => e.target.select()} />
            <div className="row end">
              {client.email && <a className="btn" href={`mailto:${encodeURIComponent(client.email)}?subject=${encodeURIComponent("Your her FIRE plan")}&body=${encodeURIComponent(`Hi ${client.name},\n\nOpen your personal plan here:\n${url}`)}`}>Open invitation email</a>}
              <button onClick={copy}>{copied ? "Copied" : "Copy link"}</button>
              <button className="primary" onClick={onClose}>Done</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
