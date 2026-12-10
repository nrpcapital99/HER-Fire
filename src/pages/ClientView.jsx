import { useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useDb } from "../hooks";
import { currentUser, canSee } from "../lib/auth";
import { savePlan } from "../lib/links";
import { captureClient, loadClient, preparePlanner } from "../lib/planner";
import { RESPONSE_FORM } from "../config/responseForm";
import ShareModal from "../components/ShareModal";

const PLANNER_URL = `${import.meta.env.BASE_URL}planner.html?v=fields1`;

export default function ClientView() {
  const { id } = useParams();
  const db = useDb();
  const user = currentUser();
  const frame = useRef(null);
  const revision = useRef(0);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [showShare, setShowShare] = useState(false);
  const [showResp, setShowResp] = useState(false);

  const client = db.clients.find((c) => c.id === id);
  if (!user) return <Navigate to="/login" replace />;
  if (!client || !canSee(user, client)) return <Navigate to="/" replace />;

  const responses = db.responses
    .filter((r) => r.clientId === id)
    .sort((a, b) => b.submittedAt - a.submittedAt);

  // Reload the saved plan into the planner each time the frame loads.
  function onFrameLoad() {
    revision.current = client.revision ?? 0;
    preparePlanner(frame.current, { advisorName: user.name || "her Capital" });
    loadClient(frame.current, client.data || { S: { client: client.name } }).catch((error) => setMsg(error.message));
  }

  async function save() {
    setSaving(true);
    try {
      const data = await captureClient(frame.current);
      const name = ((data && data.S && data.S.client) || client.name).trim() || client.name;
      revision.current = await savePlan(id, data, revision.current, name);
      setMsg("Saved at " + new Date().toLocaleTimeString());
    } catch (e) {
      setMsg("Save failed: " + e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="client-page">
      <div className="toolbar">
        <Link to="/">← Clients</Link>
        <b>{client.name}</b>
        <div className="grow" />
        <span className="muted">{msg}</span>
        <button disabled={saving} onClick={save}>Save to suite</button>
        <button onClick={() => setShowResp(true)}>Client details ({responses.length})</button>
        <button className="primary" onClick={() => setShowShare(true)}>Share link</button>
      </div>
      <iframe sandbox="allow-scripts allow-modals allow-downloads" ref={frame} src={PLANNER_URL} title="F.I.R.E planner" className="planner" onLoad={onFrameLoad} />
      {showShare && (
        <ShareModal client={client} frame={frame} revision={revision} user={user} onClose={() => setShowShare(false)} />
      )}
      {showResp && (
        <div className="modal-back" onClick={() => setShowResp(false)}>
          <div className="modal wide" onClick={(e) => e.stopPropagation()}>
            <h3>Client details · {client.name}</h3>
            {responses.length === 0 && <p className="muted">No details received yet.</p>}
            {responses.map((r) => (
              <div key={r.id || r.submittedAt} className="resp">
                <div className="muted small">Received {new Date(r.submittedAt).toLocaleString()}</div>
                <table>
                  <tbody>
                    {RESPONSE_FORM.questions.map((q) => (
                      <tr key={q.id}>
                        <th>{q.label}</th>
                        <td>{r.answers && r.answers[q.id] !== undefined ? String(r.answers[q.id]) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
            <div className="row end"><button onClick={() => setShowResp(false)}>Close</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
