import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { login, googleSignIn, emailSignIn, currentUser } from "../lib/auth";
import { FIREBASE_READY } from "../lib/firebase";
import { useBoot } from "../hooks";

// Same look as the original planner's login card (classes lg-*, styled in index.css).
export default function Login() {
  const nav = useNavigate();
  const boot = useBoot();
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState("");

  // Already signed in: go straight to the dashboard.
  useEffect(() => {
    if (currentUser()) nav("/", { replace: true });
  }, [nav, boot.status]);

  const denied = boot.status === "denied";

  function submitLocal(e) {
    e.preventDefault();
    const r = login(id, pw);
    if (r.error) return setErr(r.error);
    nav("/", { replace: true });
  }

  async function submitEmail(e) {
    e.preventDefault();
    setErr("");
    try {
      await emailSignIn(id, pw);
    } catch (ex) {
      setErr("Sign-in failed: check the email and password.");
    }
  }

  async function submitGoogle() {
    setErr("");
    try {
      await googleSignIn();
    } catch (e) {
      setErr("Sign-in failed: " + e.message);
    }
  }

  const eye = (
    <button type="button" className="lg-eye" onClick={() => setShowPw(!showPw)} title="Show/hide password">
      {showPw ? "🙈" : "👁"}
    </button>
  );

  return (
    <div className="lg-gate">
      <div className="lg-card">
        <div className="lg-brand">
          <div className="lg-logo"><img className="suite-login-logo" src={`${import.meta.env.BASE_URL}her-capital-logo.png`} alt="her Capital" /></div>
          <div className="lg-name">HER CAPITAL<span>AMFI Distributor</span></div>
        </div>
        <div className="lg-title">Advisor Login</div>
        <div className="lg-sub">F.I.R.E &amp; Wealth Planning Suite · Internal Use Only</div>

        {FIREBASE_READY ? (
          <form onSubmit={submitEmail}>
            <input
              type="email"
              className="lg-in"
              placeholder="Advisor email"
              value={id}
              onChange={(e) => setId(e.target.value)}
              autoComplete="username"
            />
            <div className="lg-passwrap">
              <input
                type={showPw ? "text" : "password"}
                className="lg-in"
                placeholder="Password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                autoComplete="current-password"
              />
              {eye}
            </div>
            <div className="lg-err">{err || (denied ? "This account is not authorised." : "")}</div>
            <button className="lg-btn" type="submit">Sign In</button>
          </form>
        ) : (
          <form onSubmit={submitLocal}>
            <input
              type="text"
              className="lg-in"
              placeholder="Advisor ID"
              value={id}
              onChange={(e) => setId(e.target.value)}
              autoComplete="off"
            />
            <div className="lg-passwrap">
              <input
                type={showPw ? "text" : "password"}
                className="lg-in"
                placeholder="Password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                autoComplete="off"
              />
              {eye}
            </div>
            <div className="lg-err">{err}</div>
            <button className="lg-btn" type="submit">Sign In</button>
          </form>
        )}

        {FIREBASE_READY && (
          <>
            <div className="lg-or">or</div>
            <button type="button" className="lg-google" onClick={submitGoogle}>Sign in with Google</button>
          </>
        )}

        <div className="lg-foot">HER CAPITAL · Confidential · v2.0<br /><span>Authorised advisor access only</span></div>
      </div>
    </div>
  );
}
