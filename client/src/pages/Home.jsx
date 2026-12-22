import { useState, useEffect } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import api, { getAuthToken, isTransientError } from "../api.js";
import { useLang } from "../LanguageContext.js";
import FirmHistory from "./FirmHistory.jsx";
import "./Home.css";

const cardIconShapes = {
  firm: (
    <>
      <path d="M3 21h18" />
      <path d="M5 21V8l7-5 7 5v13" />
      <path d="M9 21v-6h6v6" />
    </>
  ),
  soil: (
    <>
      <path d="M12 2v6" />
      <path d="M8 8h8" />
      <path d="M6 12h12" />
      <path d="M4 16h16" />
      <path d="M2 20h20" />
    </>
  ),
  plant: (
    <>
      <path d="M12 22V12" />
      <path d="M12 12C12 7 7 4 4 6" />
      <path d="M12 12C12 7 17 4 20 6" />
      <path d="M12 16c0-3-3-5-5-4" />
      <path d="M12 16c0-3 3-5 5-4" />
    </>
  ),
  gmo: (
    <>
      <path d="M7 3c10 4 10 14 0 18" />
      <path d="M17 3C7 7 7 17 17 21" />
      <path d="M8 6h8M6.5 10h11M6.5 14h11M8 18h8" />
    </>
  ),
  fertilizer: (
    <>
      <path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6l-7-3Z" />
      <path d="M12 16V9" />
      <path d="M12 12c-3 0-4-2-4-4 3 0 4 2 4 4ZM12 14c0-3 2-4 4-4 0 3-2 4-4 4Z" />
    </>
  ),
  irrigation: (
    <>
      <path d="M12 3s-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11Z" />
      <path d="M9 15a3 3 0 0 0 3 3" />
    </>
  ),
  agrochemicals: (
    <>
      <path d="M9 3h6v4H9zM10 7v3l-3 3v7h10v-7l-3-3V7" />
      <path d="M7 15h10M18 10l2-2M19 13h3M18 16l2 2" />
    </>
  ),
  intercultural: (
    <>
      <path d="m5 20 9-9" />
      <path d="m12 7 5-5 5 5-5 5" />
      <path d="M3 21h7M7 17l4 4" />
      <path d="M15 5 5 15" />
    </>
  ),
  harvestStorage: (
    <>
      <path d="M4 10h16l-2 10H6L4 10Z" />
      <path d="M3 10h18M7 10l2 10m6-10-2 10" />
      <path d="M8 7c0-2 2-3 4-3s4 1 4 3" />
    </>
  ),
  workerHealth: (
    <>
      <path d="M20.8 8.6c0 5.2-8.8 11-8.8 11s-8.8-5.8-8.8-11A4.6 4.6 0 0 1 12 6.1a4.6 4.6 0 0 1 8.8 2.5Z" />
      <path d="M9 11h6M12 8v6" />
    </>
  ),
  traceability: (
    <>
      <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
      <path d="M4 4 2 6m18-2 2 2" />
    </>
  ),
  training: (
    <>
      <path d="M3 5.5A3.5 3.5 0 0 1 6.5 2H12v18H6.5A3.5 3.5 0 0 0 3 23V5.5Z" />
      <path d="M21 5.5A3.5 3.5 0 0 0 17.5 2H12v18h5.5A3.5 3.5 0 0 1 21 23V5.5Z" />
      <path d="M6 7h3m6 0h3" />
    </>
  ),
  otherFarmInfo: (
    <>
      <path d="M3 21V9l9-6 9 6v12" />
      <path d="M2 21h20M8 21v-7h8v7M7 10h.01M12 10h.01M17 10h.01" />
    </>
  ),
  harvestMgmt: (
    <>
      <path d="M12 21V9" />
      <path d="M12 13c-4 0-6-3-6-7 4 0 6 3 6 7ZM12 10c0-4 2-6 6-6 0 4-2 6-6 6Z" />
      <path d="M8 21h8M10 18h4" />
    </>
  ),
  otherRisk: (
    <>
      <path d="M12 3 4 6v5c0 5 3 8 8 10 5-2 8-5 8-10V6l-8-3Z" />
      <path d="M12 8v5m0 3h.01" />
    </>
  ),
  previousYears: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4m10-4v4M3 10h18M8 14h3m2 0h3m-8 3h3" />
      <path d="m16 17 2 2 3-3" />
    </>
  ),
  inputStock: (
    <>
      <path d="m3 7 9-4 9 4-9 4-9-4Z" />
      <path d="M3 7v10l9 4 9-4V7M12 11v10" />
      <path d="m7 5 9 4" />
    </>
  ),
  farmInspection: (
    <>
      <rect x="5" y="4" width="14" height="18" rx="2" />
      <path d="M9 4.5h6a1.5 1.5 0 0 0-3-1 1.5 1.5 0 0 0-3 1ZM8 12l2 2 5-5m-7 9h8" />
    </>
  ),
  otherInfo: (
    <>
      <path d="M6 3h8l5 5v13H6z" />
      <path d="M14 3v5h5m-7 3v4m0 3h.01" />
    </>
  ),
};

const CardIcon = ({ name }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {cardIconShapes[name]}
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

const extraTitles = [
  ["GMO Products", "GMO crop information", "gmo"],
  ["Fertilizer", "Chemical and organic fertilizer records", "fertilizer"],
  [
    "Irrigation / Water",
    "Water source, testing and irrigation records",
    "irrigation",
  ],
  [
    "Agrochemicals",
    "Pesticide use, PHI, PPE and pest records",
    "agrochemicals",
  ],
  [
    "Intercultural Operations",
    "Weeding, mulching, traps and others",
    "intercultural",
  ],
  [
    "Harvest & Post-harvest",
    "Harvest containers and handling hygiene",
    "harvestStorage",
  ],
  [
    "Worker Health Care",
    "Hygiene, toilets, water and health checks",
    "workerHealth",
  ],
  ["Traceability", "Site identification and supply records", "traceability"],
  ["Training", "Producer / farmer training records", "training"],
  ["Other Farm Info", "Worker numbers and sales places", "otherFarmInfo"],
  ["Harvest Management", "Yield, transport and sales records", "harvestMgmt"],
  ["Other Risks", "Risk identification and management plan", "otherRisk"],
  [
    "Previous 2 Years",
    "Past two years' production information",
    "previousYears",
  ],
  ["Input Stock", "Input purchase and stock register", "inputStock"],
  ["Farm Inspection", "Inspection records", "farmInspection"],
  ["Other Information", "Any other applicable information", "otherInfo"],
];

const cardDefs = [
  {
    title: "Firm History",
    text: "View and manage firm details and records",
    icon: "firm",
    step: 0,
  },
  {
    title: "Soil Info",
    text: "Soil testing and nutrient information",
    icon: "soil",
    step: 1,
  },
  {
    title: "Plantation Info",
    text: "Plantation and sowing equipment data",
    icon: "plant",
    step: 2,
  },
  ...extraTitles.map(([title, text, icon], i) => ({
    title,
    text,
    icon,
    step: i + 3,
  })),
];

const savedUserEmail = () => {
  try {
    const savedUser = JSON.parse(
      localStorage.getItem("authUser") ||
        sessionStorage.getItem("authUser") ||
        "null",
    );
    return savedUser?.email || "";
  } catch {
    return "";
  }
};

export default function Home() {
  const token = getAuthToken() || "";
  const navigate = useNavigate();
  const { t, date } = useLang();
  const [activeStep, setActiveStep] = useState(null);
  const [editingFirm, setEditingFirm] = useState(null);
  const [firms, setFirms] = useState([]);
  const [selectedPlotId, setSelectedPlotId] = useState("");
  const [pdfError, setPdfError] = useState("");
  const [pdfLoading, setPdfLoading] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  // loading -> (retrying while the free server wakes up) -> ready | failed. Never show "no plots" unless ready.
  const [plotsState, setPlotsState] = useState("loading");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const sleep = (ms) =>
      new Promise((resolve) => window.setTimeout(resolve, ms));
    const run = async () => {
      const maxAttempts = 8;
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          const response = await api.get("/firms");
          if (cancelled) return;
          setFirms(response.data);
          setPlotsState("ready");
          return;
        } catch (error) {
          if (cancelled) return;
          if (!isTransientError(error) || attempt === maxAttempts) {
            setPlotsState("failed");
            return;
          }
          setPlotsState("retrying");
          await sleep(6000);
        }
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const retryLoadPlots = () => {
    setPlotsState("loading");
    setReloadKey((key) => key + 1);
  };

  // The plot the 19 cards below work on (latest plot until the user picks another)
  const selectedPlot =
    firms.find((firm) => firm._id === selectedPlotId) ||
    firms[firms.length - 1] ||
    null;

  const openFirmForEdit = (firm, step = 0) => {
    setEditingFirm(firm);
    setActiveStep(step);
  };

  // A card tile opens that card of the selected plot (or starts a new plot when there is none yet)
  const openCard = (step) => {
    if (selectedPlot) openFirmForEdit(selectedPlot, step);
    else openFirmForEdit(null, step);
  };

  const openNewPlot = () => openFirmForEdit(null, 0);

  const closeForm = () => {
    setActiveStep(null);
    setEditingFirm(null);
  };

  const handleFirmSaved = (savedFirm, wasEditing) => {
    setFirms((current) =>
      wasEditing
        ? current.map((firm) => (firm._id === savedFirm._id ? savedFirm : firm))
        : [...current, savedFirm].sort(
            (a, b) => (a.plotNumber || 0) - (b.plotNumber || 0),
          ),
    );
    setSelectedPlotId(savedFirm._id);
    setSuccessMessage(
      wasEditing
        ? t("Firm record updated successfully.")
        : t("Firm record submitted successfully."),
    );
    closeForm();
  };

  useEffect(() => {
    if (!successMessage) return undefined;
    const timeoutId = window.setTimeout(() => setSuccessMessage(""), 6000);
    return () => window.clearTimeout(timeoutId);
  }, [successMessage]);

  const openFirmPdf = async (firmId, bangla = false) => {
    if (pdfLoading) return;
    setPdfError("");
    const pdfWindow = window.open("about:blank", "_blank");
    if (!pdfWindow) {
      setPdfError(t("Allow pop-ups to open the firm PDF."));
      return;
    }
    pdfWindow.opener = null;
    const language = bangla ? t("Bangla") : t("English");
    setPdfLoading(language);
    try {
      pdfWindow.document.open();
      pdfWindow.document.write(`<!doctype html>
        <html lang="en">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>${t("Preparing your {language} PDF", { language })}</title>
            <style>
              * { box-sizing: border-box; }
              body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #f1f5f0; color: #23332b; font: 16px/1.6 system-ui, sans-serif; }
              main { display: flex; align-items: flex-start; gap: 16px; width: min(100%, 520px); padding: 24px; border: 1px solid #d8e4da; border-radius: 18px; background: #fff; box-shadow: 0 16px 40px rgba(20, 90, 67, .12); }
              .spinner { flex: 0 0 38px; width: 38px; height: 38px; border: 4px solid #d8e4da; border-top-color: #145a43; border-right-color: #2f8f5b; border-radius: 50%; animation: spin .85s linear infinite; }
              h1 { margin: 0; color: #145a43; font-size: 1.15rem; }
              p { margin: 6px 0 0; color: #68766d; font-size: .92rem; }
              @keyframes spin { to { transform: rotate(360deg); } }
              @media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }
            </style>
          </head>
          <body>
            <main role="status" aria-live="polite">
              <span class="spinner" aria-hidden="true"></span>
              <div>
                <h1>${t("Preparing your {language} PDF", { language })}</h1>
                <p>${t("The server may take a little while to wake up. Please wait; your document will open here automatically.")}</p>
              </div>
            </main>
          </body>
        </html>`);
      pdfWindow.document.close();
      const response = await api.get(
        `/firms/${firmId}/${bangla ? "pdf-bn" : "pdf"}`,
        { responseType: "blob" },
      );
      const pdfUrl = URL.createObjectURL(response.data);
      pdfWindow.location.href = pdfUrl;
      window.setTimeout(() => URL.revokeObjectURL(pdfUrl), 60000);
    } catch {
      pdfWindow.close();
      setPdfError(t("Unable to load the firm PDF. Please try again."));
    } finally {
      setPdfLoading("");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    sessionStorage.removeItem("token");
    localStorage.removeItem("authUser");
    sessionStorage.removeItem("authUser");
    navigate("/login");
  };

  // decode email from token (best-effort)
  let userEmail = savedUserEmail();
  let userId = token ? token.split(".")[1] || token : "anonymous";
  if (token) {
    try {
      const encodedPayload = token.split(".")[1] || "";
      const base64Payload = encodedPayload
        .replace(/-/g, "+")
        .replace(/_/g, "/");
      const paddedPayload = base64Payload.padEnd(
        Math.ceil(base64Payload.length / 4) * 4,
        "=",
      );
      const payload = JSON.parse(atob(paddedPayload));
      userEmail = payload.email || userEmail;
      userId = payload.id || encodedPayload || userId;
    } catch {
      userId = token;
    }
  }

  useEffect(() => {
    if (activeStep === null) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setActiveStep(null);
        setEditingFirm(null);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [activeStep]);

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="home-page">
      {successMessage && (
        <div className="home-toast" role="status" aria-live="polite">
          <span>{successMessage}</span>
          <button
            type="button"
            onClick={() => setSuccessMessage("")}
            aria-label={t("Dismiss notification")}
          >
            ×
          </button>
        </div>
      )}
      <div className="home-card">
        <div className="home-stripe" />

        <header className="home-header">
          <img
            className="home-logo"
            src="/logos/c.png"
            alt="Government of Bangladesh"
          />
          <div>
            <h1 className="home-title">
              {t("Program on Agricultural and Rural Transformation")}
              <br />
              {t(
                "for Nutrition, Entrepreneurship, and Resilience in Bangladesh",
              )}
            </h1>
            <div className="home-partner">PARTNER</div>
          </div>
          <img
            className="home-logo"
            src="/logos/b.png"
            alt="Department of Agricultural Extension"
          />
        </header>

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            alignItems: "center",
            gap: "10px",
            marginTop: "12px",
          }}
        >
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "6px 12px",
              background: "var(--hm-card-soft)",
              borderRadius: "20px",
              fontSize: "0.85rem",
              color: "var(--hm-navy)",
              fontWeight: 600,
            }}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
            </svg>
            {userEmail || t("User")}
          </span>
          <button
            onClick={handleLogout}
            style={{
              padding: "6px 14px",
              background: "var(--hm-red)",
              color: "#fff",
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
              fontWeight: 600,
              fontSize: "0.85rem",
            }}
          >
            {t("Logout")}
          </button>
        </div>

        <div className="home-plotbar">
          <span className="home-plotbar-label">{t("Plot")}</span>
          {firms.length > 0 ? (
            <select
              className="home-plotbar-select"
              aria-label={t("Choose a plot to work on")}
              value={selectedPlot?._id || ""}
              onChange={(event) => setSelectedPlotId(event.target.value)}
            >
              {firms.map((firm) => (
                <option key={firm._id} value={firm._id}>
                  {t("Plot {n}", { n: firm.plotNumber })} —{" "}
                  {firm.firmLineNumber}, {firm.firmMouza}
                </option>
              ))}
            </select>
          ) : (
            <span className="home-plotbar-empty">
              {plotsState === "ready"
                ? t("No plots yet — tap Add plot, or any card below, to start")
                : t("Loading your plots…")}
            </span>
          )}
          <button type="button" className="home-addplot" onClick={openNewPlot}>
            + {t("Add plot")}
          </button>
          <Link
            className="home-deliverylink"
            to={
              selectedPlot ? `/delivery?plot=${selectedPlot._id}` : "/delivery"
            }
          >
            {t("Delivery & QR label")}
          </Link>
        </div>

        {(plotsState === "retrying" || plotsState === "failed") && (
          <div
            className={`home-loadstate home-loadstate--${plotsState}`}
            role="status"
            aria-live="polite"
          >
            {plotsState === "retrying" ? (
              <>
                <span className="home-pdf-spinner" aria-hidden="true" />
                <span>
                  {t(
                    "Waking up the server… your plots will appear shortly. Please keep this page open.",
                  )}
                </span>
              </>
            ) : (
              <>
                <span>
                  {t(
                    "Couldn't load your plots. Check your connection and try again.",
                  )}
                </span>
                <button type="button" onClick={retryLoadPlots}>
                  {t("Retry")}
                </button>
              </>
            )}
          </div>
        )}

        <section className="home-hero">
          <span className="home-hero-tag">{t("GAP Certification Portal")}</span>
          <h2 className="home-hero-title">{t("Welcome")}</h2>
          <p className="home-hero-text">
            {t(
              "Developing Policy / Regulatory Framework, Strategic Action Plan, Protocol etc. for GAP Certification",
            )}
          </p>
        </section>

        <div className="home-actions">
          {cardDefs.map((c) => (
            <button
              key={c.step}
              type="button"
              className={`home-action${activeStep === c.step ? " active" : ""}`}
              onClick={() => openCard(c.step)}
              aria-haspopup="dialog"
            >
              <span className="home-action-icon">
                <CardIcon name={c.icon} />
              </span>
              <span className="home-action-body">
                <span className="home-action-title">{t(c.title)}</span>
                <span className="home-action-text">{t(c.text)}</span>
              </span>
              <ChevronIcon open={activeStep === c.step} />
            </button>
          ))}
        </div>

        {firms.length > 0 && (
          <section className="home-content" style={{ marginTop: "24px" }}>
            <span className="home-content-title">{t("My Plots")}</span>
            {pdfLoading && (
              <div
                className="home-pdf-loading"
                role="status"
                aria-live="polite"
              >
                <span className="home-pdf-spinner" aria-hidden="true" />
                <div>
                  <strong>
                    {t("Preparing your {language} PDF", {
                      language: pdfLoading,
                    })}
                  </strong>
                  <span>
                    {t(
                      "The server may take a little while to wake up. Please wait; your document will open automatically.",
                    )}
                  </span>
                </div>
              </div>
            )}
            {pdfError && (
              <p role="alert" className="home-pdf-error">
                {pdfError}
              </p>
            )}
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead>
                  <tr>
                    <th>{t("Plot")}</th>
                    <th>{t("Firm Line No.")}</th>
                    <th>{t("Mouza")}</th>
                    <th>{t("District")}</th>
                    <th>{t("Submitted")}</th>
                    <th>{t("Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {firms.map((f) => (
                    <tr key={f._id}>
                      <td>
                        <strong>{t("Plot {n}", { n: f.plotNumber })}</strong>
                      </td>
                      <td>{f.firmLineNumber}</td>
                      <td>{f.firmMouza}</td>
                      <td>{f.district}</td>
                      <td>{date(f.createdAt)}</td>
                      <td style={{ display: "flex", gap: "6px" }}>
                        <button
                          onClick={() => openFirmForEdit(f)}
                          style={{
                            padding: "4px 8px",
                            background: "var(--hm-gold-dark)",
                            color: "#fff",
                            border: "none",
                            borderRadius: "4px",
                            cursor: "pointer",
                            fontSize: "0.75rem",
                          }}
                        >
                          {t("Edit")}
                        </button>
                        <button
                          onClick={() => openFirmPdf(f._id)}
                          disabled={Boolean(pdfLoading)}
                          style={{
                            padding: "4px 8px",
                            background: "var(--hm-navy)",
                            color: "#fff",
                            border: "none",
                            borderRadius: "4px",
                            cursor: "pointer",
                            fontSize: "0.75rem",
                          }}
                        >
                          {t("View")}
                        </button>
                        <button
                          onClick={() => openFirmPdf(f._id)}
                          disabled={Boolean(pdfLoading)}
                          style={{
                            padding: "4px 8px",
                            background: "var(--hm-green-dark)",
                            color: "#fff",
                            border: "none",
                            borderRadius: "4px",
                            cursor: "pointer",
                            fontSize: "0.75rem",
                          }}
                        >
                          {t("PDF")}
                        </button>
                        <button
                          onClick={() => openFirmPdf(f._id, true)}
                          disabled={Boolean(pdfLoading)}
                          style={{
                            padding: "4px 8px",
                            background: "var(--hm-gold-dark)",
                            color: "#fff",
                            border: "none",
                            borderRadius: "4px",
                            cursor: "pointer",
                            fontSize: "0.75rem",
                          }}
                        >
                          {t("Bangla PDF")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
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
      {activeStep !== null && (
        <div
          className="home-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <section
            className="home-modal"
            role="dialog"
            aria-modal="true"
            aria-label={
              editingFirm
                ? t("Edit Plot {n}", { n: editingFirm.plotNumber })
                : t("New plot")
            }
          >
            <button
              type="button"
              className="home-modal-close"
              onClick={closeForm}
              aria-label={t("Close firm form")}
            >
              ×
            </button>
            <FirmHistory
              key={`${editingFirm?._id || "new"}-${activeStep}`}
              initialStep={activeStep}
              initialFirm={editingFirm}
              userId={userId}
              onSaved={handleFirmSaved}
              onClose={closeForm}
            />
          </section>
        </div>
      )}
    </div>
  );
}
