import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api.js";
import "./Login.css";

const MailIcon = () => (
  <svg
    className="login-icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m3 7 9 6 9-6" />
  </svg>
);

const LockIcon = () => (
  <svg
    className="login-icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post("/login", { email, password });
      localStorage.setItem("token", res.data.token);
      navigate("/home");
    } catch (err) {
      alert(err.response?.data?.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        {/* Header */}
        <header className="login-header">
          <img
            className="login-logo"
            src="/logos/c.png"
            alt="Government of Bangladesh"
          />
          <div>
            <h1 className="login-title">
              Program on Agricultural and Rural Transformation for Nutrition,
              Entrepreneurship, and Resilience in Bangladesh
            </h1>
            <div className="login-partner">PARTNER</div>
          </div>
          <img
            className="login-logo"
            src="/logos/b.png"
            alt="Department of Agricultural Extension"
          />
        </header>

        <div className="login-banner">Login</div>
        <p className="login-subtitle">GAP Certification Portal</p>

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="login-field">
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder=" "
              required
            />
            <label htmlFor="email">Email</label>
            <MailIcon />
          </div>

          <div className="login-field has-toggle">
            <input
              id="password"
              type={showPass ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder=" "
              required
            />
            <label htmlFor="password">Password</label>
            <LockIcon />
            <button
              type="button"
              className="login-toggle"
              onClick={() => setShowPass((s) => !s)}
            >
              {showPass ? "Hide" : "Show"}
            </button>
          </div>

          <button type="submit" className="login-btn" disabled={loading}>
            {loading ? "Logging in..." : "Login"}
          </button>

          <p className="login-switch">
            Don't have an account? <Link to="/signup">Sign up</Link>
          </p>
        </form>

        {/* Footer */}
        <footer className="login-footer">
          <div className="login-footer-item">
            <img src="/logos/a.png" alt="ARMS" className="login-footer-logo" />
            <div className="login-footer-text">
              <strong>AR MALIK SEEDS PVT. LTD.</strong>
            </div>
          </div>
          <div className="login-footer-item">
            <img
              src="/logos/d.png"
              alt="Matrix"
              className="login-footer-logo login-footer-logo--matrix"
            />
            <div className="login-footer-text">
              <strong>MATRIX BUSINESS DEVELOPMENT LTD</strong>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
