import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api.js";
import "./Login.css";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [loading, setLoading] = useState(false);
  const [requestingReset, setRequestingReset] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const res = await api.post("/login", { email: email.trim(), password });
      localStorage.removeItem("token");
      sessionStorage.removeItem("token");
      localStorage.removeItem("authUser");
      sessionStorage.removeItem("authUser");
      const storage = remember ? localStorage : sessionStorage;
      storage.setItem("token", res.data.token);
      storage.setItem("authUser", JSON.stringify(res.data.user));
      navigate("/home");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to log in. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e) => {
    e.preventDefault();
    setRequestingReset(true);
    setError("");
    setMessage("");
    try {
      const res = await api.post("/forgot-password", { email: email.trim() });
      setMessage(res.data.message);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to request a reset link right now.");
    } finally {
      setRequestingReset(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card auth-card">
        <header className="login-header">
          <img className="login-logo" src="/logos/c.png" alt="Government of Bangladesh" />
          <div>
            <h1 className="login-title">
              Program on Agricultural and Rural Transformation for Nutrition,
              Entrepreneurship, and Resilience in Bangladesh
            </h1>
            <div className="login-partner">PARTNER</div>
          </div>
          <img className="login-logo" src="/logos/b.png" alt="Department of Agricultural Extension" />
        </header>

        <h2 className="login-banner">{showForgot ? "Reset password" : "Welcome back"}</h2>
        <p className="login-subtitle">GAP Certification Portal</p>

        {showForgot ? (
          <form className="login-form" onSubmit={handleForgot}>
            <p className="auth-helper">
              Enter the email on your account. If it exists, we’ll send a one-hour password reset link.
            </p>
            <div className="login-field">
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder=" "
                required
                aria-invalid={Boolean(email) && !emailLooksValid}
              />
              <label htmlFor="reset-email">Email address</label>
            </div>
            {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
            {message && <p className="auth-message auth-message--success" role="status">{message}</p>}
            <button type="submit" className="login-btn" disabled={requestingReset}>
              {requestingReset ? <><span className="auth-spinner" /> Sending link…</> : "Send reset link"}
            </button>
            <button
              type="button"
              className="auth-text-button"
              onClick={() => { setShowForgot(false); setError(""); setMessage(""); }}
            >
              Back to login
            </button>
          </form>
        ) : (
          <form className={`login-form${error ? " has-error" : ""}`} onSubmit={handleLogin}>
            <div className="login-field">
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder=" "
                required
                aria-invalid={Boolean(email) && !emailLooksValid}
              />
              <label htmlFor="email">Email address</label>
              {email && !emailLooksValid && <small className="field-hint field-hint--error">Enter a valid email address.</small>}
            </div>

            <div className="login-field has-toggle">
              <input
                id="password"
                type={showPass ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                onKeyDown={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                onBlur={() => setCapsLock(false)}
                placeholder=" "
                required
              />
              <label htmlFor="password">Password</label>
              <button
                type="button"
                className="login-toggle"
                onClick={() => setShowPass((shown) => !shown)}
                aria-label={showPass ? "Hide password" : "Show password"}
              >
                {showPass ? "Hide" : "Show"}
              </button>
              {capsLock && <small className="field-hint field-hint--warning">Caps Lock is on</small>}
            </div>

            <div className="login-options">
              <label className="remember-option">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                Remember me
              </label>
              <button type="button" className="auth-text-button" onClick={() => { setShowForgot(true); setError(""); setMessage(""); }}>
                Forgot password?
              </button>
            </div>

            {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
            <button type="submit" className="login-btn" disabled={loading}>
              {loading ? <><span className="auth-spinner" /> Logging in…</> : "Login"}
            </button>

            <p className="login-switch">
              Don’t have an account? <Link to="/signup">Create account</Link>
            </p>
            <p className="login-switch">
              Authorized officer? <Link to="/inspector/login">Inspector sign in</Link>
            </p>
          </form>
        )}

        <footer className="login-footer">
          <div className="login-footer-item">
            <img src="/logos/a.png" alt="ARMS" className="login-footer-logo" />
            <div className="login-footer-text"><strong>AR MALIK SEEDS PVT. LTD.</strong></div>
          </div>
          <div className="login-footer-item">
            <img src="/logos/d.png" alt="Matrix" className="login-footer-logo login-footer-logo--matrix" />
            <div className="login-footer-text"><strong>MATRIX BUSINESS DEVELOPMENT LTD</strong></div>
          </div>
        </footer>
      </div>
    </div>
  );
}
