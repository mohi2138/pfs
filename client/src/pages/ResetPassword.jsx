import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../api.js";
import { useLang } from "../LanguageContext.js";
import "./Login.css";

export default function ResetPassword() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { t } = useLang();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    if (password.length < 8) {
      setError(t("Password must be at least 8 characters."));
      return;
    }
    if (password !== confirmPassword) {
      setError(t("Passwords do not match."));
      return;
    }

    setLoading(true);
    try {
      const response = await api.post(`/reset-password/${token}`, { password });
      setMessage(t(response.data.message));
    } catch (err) {
      setError(t(err.response?.data?.message || "Unable to reset your password. Request a new link."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card auth-card">
        <header className="login-header">
          <img className="login-logo" src="/logos/c.png" alt={t("Government of Bangladesh")} />
          <div>
            <h1 className="login-title">
              Program on Agricultural and Rural Transformation for Nutrition,
              Entrepreneurship, and Resilience in Bangladesh
            </h1>
            <div className="login-partner">PARTNER</div>
          </div>
          <img className="login-logo" src="/logos/b.png" alt={t("Department of Agricultural Extension")} />
        </header>

        <h2 className="login-banner">{t("Choose a new password")}</h2>
        <p className="login-subtitle">{t("GAP Certification Portal")}</p>

        {message ? (
          <div className="login-form">
            <p className="auth-message auth-message--success" role="status">{message}</p>
            <button type="button" className="login-btn" onClick={() => navigate("/login")}>{t("Go to login")}</button>
          </div>
        ) : (
          <form className="login-form" onSubmit={handleSubmit}>
            <p className="auth-helper">{t("Choose a new password with at least 8 characters.")}</p>
            <div className="login-field">
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder=" "
                minLength={8}
                required
              />
              <label htmlFor="new-password">{t("New password")}</label>
            </div>
            <div className="login-field">
              <input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder=" "
                minLength={8}
                required
              />
              <label htmlFor="confirm-password">{t("Confirm new password")}</label>
            </div>
            {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
            <button type="submit" className="login-btn" disabled={loading}>
              {loading ? <><span className="auth-spinner" /> {t("Updating…")}</> : t("Reset password")}
            </button>
          </form>
        )}
        <p className="login-switch"><Link to="/login">{t("Back to login")}</Link></p>
      </div>
    </div>
  );
}
