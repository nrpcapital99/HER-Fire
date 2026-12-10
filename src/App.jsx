import { useEffect } from "react";
import { HashRouter, Routes, Route, Navigate, useParams } from "react-router-dom";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import ClientView from "./pages/ClientView";
import ShareView from "./pages/ShareView";
import Bulk from "./pages/Bulk";
import Admin from "./pages/Admin";
import { useBoot } from "./hooks";

// HashRouter so the app works from any static host with no server rewrites.
export default function App() {
  const boot = useBoot();

  // Show database errors (for example, a rule that refused a save) instead of failing silently.
  useEffect(() => {
    const show = (e) => alert("Could not save: " + e.detail);
    window.addEventListener("her-error", show);
    return () => window.removeEventListener("her-error", show);
  }, []);

  if (boot.status === "loading") return <div className="center muted">Loading…</div>;

  return (
    <HashRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/s/:token" element={<SharedRoute />} />
        <Route path="/" element={<Dashboard />} />
        <Route path="/client/:id" element={<ClientView />} />
        <Route path="/bulk" element={<Bulk />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}

function SharedRoute() {
  const { token } = useParams();
  return <ShareView key={token} />;
}
