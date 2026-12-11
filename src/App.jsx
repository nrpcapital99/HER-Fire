import { Suspense, lazy, useEffect } from "react";
import { HashRouter, Routes, Route, Navigate, useParams } from "react-router-dom";
import ShareView from "./pages/ShareView";
import { useBoot } from "./hooks";

// Staff-only pages are loaded on demand so a client opening a shared link
// (the common case, often on mobile) does not download the whole staff app.
const Login = lazy(() => import("./pages/Login"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const ClientView = lazy(() => import("./pages/ClientView"));
const Bulk = lazy(() => import("./pages/Bulk"));
const Admin = lazy(() => import("./pages/Admin"));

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
      <Suspense fallback={<div className="center muted">Loading…</div>}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/s/:token" element={<SharedRoute />} />
          <Route path="/" element={<Dashboard />} />
          <Route path="/client/:id" element={<ClientView />} />
          <Route path="/bulk" element={<Bulk />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </HashRouter>
  );
}

function SharedRoute() {
  const { token } = useParams();
  return <ShareView key={token} />;
}
