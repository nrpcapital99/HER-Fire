import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useDb, useNow } from "../hooks";
import { consumePdf, linkStatus, openSharedPlan, savePlan } from "../lib/links";
import { loadClient, captureClient, preparePlanner } from "../lib/planner";
import { watchLink } from "../lib/store";
import { ensureAnonymous } from "../lib/auth";
import { FIREBASE_READY } from "../lib/firebase";
import ResponseForm from "../components/ResponseForm";

const PLANNER_URL = `${import.meta.env.BASE_URL}planner.html?v=fields4`;

function fmt(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (n) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

// Public page for a client's shared link. No sign-in. Expiry and PDF limit are checked here
// and must be enforced on the server too once Firebase is connected.
export default function ShareView() {
  const { token } = useParams();
  const db = useDb();
  const now = useNow();
  const frame = useRef(null);
  const [loaded, setLoaded] = useState(!FIREBASE_READY);
  const [viewerUid, setViewerUid] = useState(null);
  const [accessFailed, setAccessFailed] = useState(false);
  const [plan, setPlan] = useState(undefined);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [showForm, setShowForm] = useState(false);

  // Firebase mode: sign in anonymously (if no one is signed in) and watch this one link.
  useEffect(() => {
    if (!FIREBASE_READY) return undefined;
    let unsub = () => {};
    let cancelled = false;
    ensureAnonymous()
      .then((viewer) => {
        if (cancelled) return;
        setViewerUid(viewer.uid);
        unsub = watchLink(token, () => setLoaded(true));
      })
      .catch(() => {
        if (!cancelled) setAccessFailed(true);
      });
    return () => { cancelled = true; unsub(); };
  }, [token]);

  const link = db.links.find((l) => l.token === token) || null;
  const status = linkStatus(link, now);

  const localClient = db.clients.find((client) => client.id === link?.clientId);
  useEffect(() => {
    if (!link?.live) return undefined;
    if (!FIREBASE_READY) {
      if (localClient) setPlan((current) => current ?? { ...localClient, revision: localClient.revision ?? 0 });
      return undefined;
    }
    if (!viewerUid) return undefined;
    let cancelled = false;
    openSharedPlan(link, viewerUid)
      .then((value) => { if (!cancelled) setPlan(value); })
      .catch(() => { if (!cancelled) setPlan(null); });
    return () => { cancelled = true; };
  }, [link?.token, link?.live, localClient?.id, viewerUid]);

  async function save() {
    setSaving(true);
    try {
      const data = await captureClient(frame.current);
      const revision = await savePlan(link.clientId, data, plan.revision, undefined, link.editable.fields);
      setPlan({ ...plan, revision });
      setMessage("Plan saved.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  }

  if (accessFailed) {
    return (
      <div className="expired">
        <h2>The planner could not connect</h2>
        <p>Try reopening the link. If the problem continues, contact your relationship manager.</p>
        <button onClick={() => window.location.reload()}>Try again</button>
      </div>
    );
  }
  if (!loaded) return <div className="center muted">Loading…</div>;

  function onLoad() {
    const f = frame.current;
    if (!f || !link) return;
    preparePlanner(f, {
      editable: link.editable,
      advisorName: link.advisorName || "her Capital",
      reservePdf: () => consumePdf(token),
      onPrintChange: setPrinting,
    });
    const data = link.live ? plan?.data : link.snapshot;
    loadClient(f, data || { S: { client: plan?.name || link.clientName } }).catch((error) => setMessage(error.message));
  }

  const left = link && link.expiresAt ? link.expiresAt - now : null;

  return (
    <div className="share-page">
      <div className="share-bar">
        <b>{link ? link.clientName : "Shared plan"}</b>
        <span>{left !== null ? (left > 0 ? `Expires in ${fmt(left)}` : "Expired") : "No time limit"}</span>
        {link && link.maxPdfs != null && (
          <span>PDFs left: {Math.max(0, link.maxPdfs - link.pdfCount)} of {link.maxPdfs}</span>
        )}
        <div className="grow" />
        <span role="status">{message}</span>
        {status.ok && plan && (link?.editable.inputs || link?.editable.fields?.length > 0) && <button disabled={saving} onClick={save}>Save plan</button>}
        {link && status.ok && link.collectResponses && (
          <button className="small" onClick={() => setShowForm(true)}>Send your details</button>
        )}
      </div>

      {showForm && link && (
        <div className="modal-back">
          <div className="modal">
            <ResponseForm link={link} onDone={() => setShowForm(false)} />
          </div>
        </div>
      )}

      {!status.ok && !printing && (
        <div className="expired">
          <h2>This link is no longer available</h2>
          <p>{status.reason}</p>
          <p className="muted">Please contact your relationship manager for a new link.</p>
        </div>
      )}

      {link?.live && status.ok && plan === undefined && <p className="center">Loading plan…</p>}
      {link?.live && status.ok && plan === null && <p className="center">This plan is unavailable.</p>}
      {link && (status.ok || printing) && (!link.live || plan) && (
        <iframe sandbox="allow-scripts allow-modals allow-downloads" ref={frame} src={PLANNER_URL} title="Shared F.I.R.E plan" className="planner" onLoad={onLoad} />
      )}
    </div>
  );
}
