import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useDb } from "../hooks";
import { currentUser, canSee, logout } from "../lib/auth";
import { update } from "../lib/store";

export default function Dashboard() {
  const db = useDb();
  const nav = useNavigate();
  const user = currentUser();
  const [name, setName] = useState("");
  if (!user) return <Navigate to="/login" replace />;

  const visible = db.clients.filter((c) => canSee(user, c));
  const rmName = (id) => (db.users.find((u) => u.id === id) || {}).name || "—";

  function addClient(e) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    update((d) => d.clients.push({ id: "c" + Date.now(), name: n, email: "", rmId: user.id, data: null }));
    setName("");
  }

  function openBulk() {
    window.open(`${window.location.origin}${window.location.pathname}#/bulk`, "her-bulk-sender", "width=1200,height=820");
  }

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand suite-brand"><img src={`${import.meta.env.BASE_URL}her-capital-logo.png`} alt="her Capital" />F.I.R.E Suite</div>
        <div className="grow" />
        <span className="muted">{user.name} (RM)</span>
        <Link className="btn" to="/admin">My links</Link>
        {user.role === "admin" && <button className="btn" onClick={openBulk}>Bulk invitations</button>}
        <button className="btn" onClick={() => { logout(); nav("/login", { replace: true }); }}>Sign out</button>
      </header>

      <main>
        <h2>My clients</h2>
        <form className="row" onSubmit={addClient}>
          <input placeholder="New client name" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="primary" type="submit">Create client</button>
        </form>

        <table>
          <thead>
            <tr><th>Client</th><th>Email</th><th>Saved plan</th><th /></tr>
          </thead>
          <tbody>
            {visible.length === 0 && <tr><td colSpan={4} className="muted">No clients yet.</td></tr>}
            {visible.map((c) => (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td>{c.email || <span className="muted">—</span>}</td>
                <td>{c.data ? "Yes" : <span className="muted">Not yet</span>}</td>
                <td><Link className="btn small" to={`/client/${c.id}`}>Open</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </main>
    </div>
  );
}
