import { Link, Navigate } from "react-router-dom";
import { useDb, useNow } from "../hooks";
import { currentUser } from "../lib/auth";
import { linkStatus, revokeLink } from "../lib/links";

// "My links": the share links this RM created, with their status. Each RM sees only its own.
export default function Admin() {
  const db = useDb();
  const now = useNow();
  const user = currentUser();

  if (!user) return <Navigate to="/login" replace />;

  const mine = db.links.filter((l) => l.createdBy === user.id);

  return (
    <div className="page">
      <header className="topbar">
        <Link to="/">← Dashboard</Link>
        <div className="brand">My share links</div>
      </header>
      <main>
        <table>
          <thead>
            <tr><th>Client</th><th>Created</th><th>Expiry</th><th>PDFs</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {mine.length === 0 && <tr><td colSpan={6} className="muted">No links yet.</td></tr>}
            {[...mine].sort((a, b) => b.createdAt - a.createdAt).map((l) => {
              const s = linkStatus(l, now);
              return (
                <tr key={l.token}>
                  <td>{l.clientName}</td>
                  <td>{new Date(l.createdAt).toLocaleString()}</td>
                  <td>{l.expiresAt ? new Date(l.expiresAt).toLocaleString() : "None"}</td>
                  <td>{l.pdfCount}{l.maxPdfs ? ` / ${l.maxPdfs}` : ""}</td>
                  <td>{s.ok ? "Active" : <span className="err">Inactive</span>}</td>
                  <td>{!l.revoked && s.ok && <button className="small" onClick={() => revokeLink(l.token)}>Revoke</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </main>
    </div>
  );
}
