import { useState } from "react";
import { Navigate } from "react-router-dom";
import FirmHistory from "./FirmHistory.jsx";
import "./Home.css";

const FirmIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 21h18" />
    <path d="M5 21V8l7-5 7 5v13" />
    <path d="M9 21v-6h6v6" />
    <path d="M9 11h.01M15 11h.01" />
  </svg>
);

const ChevronIcon = ({ open }) => (
  <svg
    className={`home-chevron${open ? " open" : ""}`}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export default function Home() {
  const token = localStorage.getItem("token");
  const [showFirm, setShowFirm] = useState(false);

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="home-page">
      <div className="home-card">
        <div className="home-stripe" />

        {/* Header */}
        <header className="home-header">
          <img
            className="home-logo"
            src="/logos/c.png"
            alt="Government of Bangladesh"
          />
          <div>
            <h1 className="home-title">
              Program on Agricultural and Rural Transformation for Nutrition,
              Entrepreneurship, and Resilience in Bangladesh
            </h1>
            <div className="home-partner">PARTNER</div>
          </div>
          <img
            className="home-logo"
            src="/logos/b.png"
            alt="Department of Agricultural Extension"
          />
        </header>

        {/* Hero banner */}
        <section className="home-hero">
          <span className="home-hero-tag">GAP Certification Portal</span>
          <h2 className="home-hero-title">Welcome</h2>
          <p className="home-hero-text">
            Developing Policy / Regulatory Framework, Strategic Action Plan,
            Protocol etc. for GAP Certification
          </p>
        </section>

        {/* Action card */}
        <div className="home-actions">
          <button
            type="button"
            className={`home-action${showFirm ? " active" : ""}`}
            onClick={() => setShowFirm((s) => !s)}
            aria-expanded={showFirm}
          >
            <span className="home-action-icon">
              <FirmIcon />
            </span>
            <span className="home-action-body">
              <span className="home-action-title">
                Firm History &amp; Management
              </span>
              <span className="home-action-text">
                {showFirm
                  ? "Click to close the section"
                  : "View and manage your firm's details and records"}
              </span>
            </span>
            <ChevronIcon open={showFirm} />
          </button>
        </div>

        {/* Firm History panel — every input inside gets the themed style */}
        {showFirm && (
          <section className="home-content">
            <span className="home-content-title">
              Firm History &amp; Management
            </span>
            <FirmHistory />
          </section>
        )}

        {/* Footer */}
        <footer className="home-footer">
          <div className="home-footer-item">
            <img src="/logos/a.png" alt="ARMS" className="home-footer-logo" />
            <div className="home-footer-text">
              <strong>AR MALIK SEEDS PVT. LTD.</strong>
            </div>
          </div>
          <div className="home-footer-item">
            <img
              src="/logos/d.png"
              alt="Matrix"
              className="home-footer-logo home-footer-logo--matrix"
            />
            <div className="home-footer-text">
              <strong>MATRIX BUSINESS DEVELOPMENT LTD</strong>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
