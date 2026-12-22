import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import inspectorApi, { INSPECTOR_TOKEN_KEY } from "../inspectorApi.js";
import "./Login.css";

export default function InspectorLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const { data } = await inspectorApi.post("/inspector/login", {
        email: email.trim(),
        password,
      });
      sessionStorage.setItem(INSPECTOR_TOKEN_KEY, data.token);
      navigate("/inspector", { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card auth-card">
        <header className="login-header">
          <img className="login-logo" src="/logos/c.png" alt="Government of Bangladesh" />
          <div>
            <h1 className="login-title">PARTNER Agriculture Portal</h1>
            <div className="login-partner">INSPECTOR ACCESS</div>
          </div>
          <img className="login-logo" src="/logos/b.png" alt="Department of Agricultural Extension" />
        </header>
        <h2 className="login-banner">Inspector sign in</h2>
        <p className="login-subtitle">Authorized inspection staff only</p>
        <form className="login-form" onSubmit={handleSubmit}>
          <div className="login-field">
            <input
              id="inspector-email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder=" "
              required
            />
            <label htmlFor="inspector-email">Inspector email</label>
          </div>
          <div className="login-field">
            <input
              id="inspector-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder=" "
              required
            />
            <label htmlFor="inspector-password">Password</label>
          </div>
          {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
          <button type="submit" className="login-btn" disabled={loading}>
            {loading ? <><span className="auth-spinner" /> Signing in…</> : "Sign in"}
          </button>
          <p className="login-switch"><Link to="/login">Farmer sign in</Link></p>
        </form>
      </div>
    </div>
  );
}
