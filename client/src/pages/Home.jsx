import { useState } from "react";
import { Navigate } from "react-router-dom";
import FirmHistory from "./FirmHistory.jsx";
import "./Home.css";

const FirmIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 21h18" />
    <path d="M5 21V8l7-5 7 5v13" />
    <path d="M9 21v-6h6v6" />
  </svg>
);

const SoilIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2v6" />
    <path d="M8 8h8" />
    <path d="M6 12h12" />
    <path d="M4 16h16" />
    <path d="M2 20h20" />
  </svg>
);

const PlantIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22V12" />
    <path d="M12 12C12 7 7 4 4 6" />
    <path d="M12 12C12 7 17 4 20 6" />
    <path d="M12 16c0-3-3-5-5-4" />
    <path d="M12 16c0-3 3-5 5-4" />
  </svg>
);

const ChevronIcon = ({ open }) => (
  <svg className={`home-chevron${open ? " open" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m6 9 6 6 6-6" />
  </svg>
);

const cardDefs = [
  { title: "Firm History", text: "View and manage firm details and records", icon: <FirmIcon />, step: 0 },
  { title: "Soil Info", text: "Soil testing and nutrient information", icon: <SoilIcon />, step: 1 },
  { title: "Plantation Info", text: "Plantation and sowing equipment data", icon: <PlantIcon />, step: 2 },
];

export default function Home() {
  const token = localStorage.getItem("token");
  const [activeStep, setActiveStep] = useState(null);
  const [unlocked, setUnlocked] = useState(1);

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  const handleUnlock = (stepIdx) => {
    setUnlocked((u) => Math.max(u, stepIdx + 2));
  };

  return (
    <div className="home-page">
      <div className="home-card">
        <div className="home-stripe" />

        <header className="home-header">
          <img className="home-logo" src="/logos/c.png" alt="Government of Bangladesh" />
          <div>
            <h1 className="home-title">Program on Agricultural and Rural Transformation for Nutrition, Entrepreneurship, and Resilience in Bangladesh</h1>
            <div className="home-partner">PARTNER</div>
          </div>
          <img className="home-logo" src="/logos/b.png" alt="Department of Agricultural Extension" />
        </header>

        <section className="home-hero">
          <span className="home-hero-tag">GAP Certification Portal</span>
          <h2 className="home-hero-title">Welcome</h2>
          <p className="home-hero-text">Developing Policy / Regulatory Framework, Strategic Action Plan, Protocol etc. for GAP Certification</p>
        </section>

        <div className="home-actions">
          {cardDefs.slice(0, unlocked).map((c) => (
            <button
              key={c.step}
              type="button"
              className={`home-action${activeStep === c.step ? " active" : ""}`}
              onClick={() => setActiveStep(activeStep === c.step ? null : c.step)}
              aria-expanded={activeStep === c.step}
            >
              <span className="home-action-icon">{c.icon}</span>
              <span className="home-action-body">
                <span className="home-action-title">{c.title}</span>
                <span className="home-action-text">{c.text}</span>
              </span>
              <ChevronIcon open={activeStep === c.step} />
            </button>
          ))}
        </div>

        <section className="home-content" style={{ display: activeStep === null ? "none" : "block" }}>
          {activeStep !== null && (
            <>
              <span className="home-content-title">{cardDefs[activeStep].title}</span>
              <button
                type="button"
                onClick={() => setActiveStep(null)}
                style={{
                  position: "absolute",
                  top: "8px",
                  right: "12px",
                  background: "transparent",
                  border: "none",
                  fontSize: "1.4rem",
                  cursor: "pointer",
                  color: "#1f2a6b",
                  fontWeight: 700,
                }}
                aria-label="Minimize"
              >
                ×
              </button>
            </>
          )}
          <FirmHistory initialStep={activeStep ?? 0} onUnlock={handleUnlock} />
        </section>

        <footer className="home-footer">
          <div className="home-footer-item">
            <img src="/logos/a.png" alt="ARMS" className="home-footer-logo" />
            <div className="home-footer-text"><strong>AR MALIK SEEDS PVT. LTD.</strong></div>
          </div>
          <div className="home-footer-item">
            <img src="/logos/d.png" alt="Matrix" className="home-footer-logo home-footer-logo--matrix" />
            <div className="home-footer-text"><strong>MATRIX BUSINESS DEVELOPMENT LTD</strong></div>
          </div>
        </footer>
      </div>
    </div>
  );
}
