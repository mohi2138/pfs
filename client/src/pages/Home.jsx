import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import api, { getAuthToken } from "../api.js";
import FirmHistory from "./FirmHistory.jsx";
import "./Home.css";

const informationSections = [
  {
    title: "Firm History",
    description: "Firm profile, location, ownership, and management details.",
    step: 0,
    icon: "firm",
    fields: ["firmLineNumber", "firmMouza", "union", "upzilla", "district", "firmOwnership"],
  },
  {
    title: "Soil Info",
    description: "Soil nutrients, pH, salinity tests, and related measures.",
    step: 1,
    icon: "soil",
    fields: ["soilNutrients.status", "phTest.status", "soilSalinity.status"],
  },
  {
    title: "Plantation Info",
    description: "Seed source, quality, planting, and sowing information.",
    step: 2,
    icon: "plant",
    fields: ["purchasedSeedQty", "sellerName", "varietyName", "sowingDate"],
  },
];

const getValue = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);
const hasValue = (value) => value !== undefined && value !== null && value !== "";

const recordDetailSections = [
  {
    title: "Firm History",
    fields: [
      ["Firm line number", "firmLineNumber"],
      ["Firm Mouza", "firmMouza"],
      ["Union", "union"],
      ["Upazila", "upzilla"],
      ["District", "district"],
      ["Boundary — East", "firmBoundary.east"],
      ["Boundary — West", "firmBoundary.west"],
      ["Boundary — North", "firmBoundary.north"],
      ["Boundary — South", "firmBoundary.south"],
      ["Nearby firms", "nearbyFirmsDescription"],
      ["Hazardous installations nearby", "nearbyHazardous"],
      ["FMP / ICS available", "fmpOrIcs"],
      ["Establishment year", "firmEstablishmentYear"],
      ["Ownership", "firmOwnership"],
      ["Land area (decimals)", "landAreaDecimals"],
      ["Soil type", "soilType"],
      ["Production type", "productionType"],
      ["Crops produced", "cropsProduced"],
      ["Number of trees / gardens", "numberOfTreesOrGardens"],
      ["Firm layout", "firmLayout"],
    ],
  },
  {
    title: "Soil Info",
    fields: [
      ["Nutrient test status", "soilNutrients.status"],
      ["Nutrient test date", "soilNutrients.testDate"],
      ["Tested by", "soilNutrients.testedBy"],
      ["Testing fee", "soilNutrients.testingFee"],
      ["Other measures", "soilNutrients.otherMeasures"],
      ["pH test status", "phTest.status"],
      ["pH test date", "phTest.testDate"],
      ["Tested by", "phTest.testedBy"],
      ["Testing fee", "phTest.testingFee"],
      ["Other measures", "phTest.otherMeasures"],
      ["Salinity test status", "soilSalinity.status"],
      ["Salinity test date", "soilSalinity.testDate"],
      ["Tested by", "soilSalinity.testedBy"],
      ["Testing fee", "soilSalinity.testingFee"],
      ["Other measures", "soilSalinity.otherMeasures"],
    ],
  },
  {
    title: "Plantation Info",
    fields: [
      ["Purchased seed / plants quantity", "purchasedSeedQty"],
      ["Seller name", "sellerName"],
      ["Seller address", "sellerAddress"],
      ["Price", "price"],
      ["Variety name", "varietyName"],
      ["Germination rate", "germinationRate"],
      ["Purity rate", "purityRate"],
      ["Healthy status", "healthyStatus"],
      ["Sower name", "sowerName"],
      ["Sowing date", "sowingDate"],
      ["Sowing distance", "sowingDistance"],
      ["Seed needed per decimal", "seedNeededPerDecimal"],
      ["Suggestor name", "suggestorName"],
    ],
  },
];

function sectionStatus(section, firm) {
  if (!firm) return "not-started";
  const values = section.fields.map((field) => getValue(firm, field));
  if (!values.some(hasValue)) return "not-started";
  return values.every(hasValue) ? "done" : "in-progress";
}

function SectionIcon({ name }) {
  const shared = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };
  if (name === "firm") {
    return <svg {...shared}><path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6" /></svg>;
  }
  if (name === "soil") {
    return <svg {...shared}><path d="M12 2v6M8 8h8M6 12h12M4 16h16M2 20h20" /></svg>;
  }
  return <svg {...shared}><path d="M12 22V12M12 12C12 7 7 4 4 6M12 12c0-5 5-8 8-6M12 16c0-3-3-5-5-4m5 4c0-3 3-5 5-4" /></svg>;
}

function displayRecordValue(value) {
  if (!hasValue(value)) return "Not provided";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function readStoredUser() {
  const serialized = localStorage.getItem("authUser") || sessionStorage.getItem("authUser");
  if (!serialized) return null;
  try {
    return JSON.parse(serialized);
  } catch {
    return null;
  }
}

export default function Home() {
  const token = getAuthToken();
  const navigate = useNavigate();
  const [firms, setFirms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [wizard, setWizard] = useState(null);
  const [detailTarget, setDetailTarget] = useState(null);
  const [detailSection, setDetailSection] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState("");
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const user = readStoredUser();

  const loadFirms = useCallback(async () => {
    try {
      const response = await api.get("/firms");
      setFirms(response.data);
      setLoadError("");
    } catch (error) {
      setLoadError(error.response?.data?.message || "Could not load your firm records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api.get("/firms", { signal: controller.signal })
      .then((response) => {
        setFirms(response.data);
        setLoadError("");
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadError(error.response?.data?.message || "Could not load your firm records.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(""), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!wizard) return undefined;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById("firm-editor")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [wizard]);

  useEffect(() => {
    if (!detailTarget) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setDetailTarget(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [detailTarget]);

  const latestFirm = firms[0];
  const completedSections = informationSections.filter((section) => sectionStatus(section, latestFirm) === "done").length;
  const filteredFirms = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return firms;
    return firms.filter((firm) =>
      [firm.firmLineNumber, firm.firmMouza, firm.union, firm.upzilla, firm.district]
        .some((value) => String(value || "").toLowerCase().includes(normalized)),
    );
  }, [firms, query]);

  if (!token) return <Navigate to="/login" replace />;

  const handleLogout = () => {
    localStorage.removeItem("token");
    sessionStorage.removeItem("token");
    localStorage.removeItem("authUser");
    sessionStorage.removeItem("authUser");
    navigate("/login");
  };

  const openNewRecord = (card) => {
    setWizard((current) =>
      current && !current.firm && current.step === card.step
        ? null
        : { step: card.step, firm: null, title: card.title },
    );
  };

  const handleSave = (firm, editing) => {
    setWizard(null);
    setToast(editing ? "Firm record updated." : "Firm record saved.");
    loadFirms();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/firms/${deleteTarget._id}`);
      setFirms((current) => current.filter((firm) => firm._id !== deleteTarget._id));
      setToast("Firm record deleted.");
      setDeleteTarget(null);
    } catch (error) {
      setToast(error.response?.data?.message || "Could not delete the firm record.");
    } finally {
      setDeleting(false);
    }
  };

  const openPdf = async (firm, download = false) => {
    const popup = download ? null : window.open("about:blank", "_blank");
    try {
      const response = await api.get(`/firms/${firm._id}/pdf`, { responseType: "blob" });
      const url = URL.createObjectURL(response.data);
      if (popup) {
        popup.location.href = url;
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.download = `firm-${firm.firmLineNumber || firm._id}.pdf`;
        link.click();
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      popup?.close();
      setToast(error.response?.data?.message || "Could not open the firm PDF.");
    }
  };

  const openEdit = (firm) => {
    setWizard({ step: 0, firm, title: "Edit firm record" });
  };

  const openDetails = (firm) => {
    setDetailTarget(firm);
    setDetailSection(0);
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

        <div className="home-account-bar">
          <div className="home-user-menu">
            <button
              type="button"
              className="home-user"
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
              onClick={() => setUserMenuOpen((open) => !open)}
            >
            <span className="home-user-avatar" aria-hidden="true">{(user?.name || user?.email || "U").slice(0, 1).toUpperCase()}</span>
            <span>{user?.name || user?.email || "Portal user"}</span>
              <span className="home-user-chevron" aria-hidden="true">⌄</span>
            </button>
            {userMenuOpen && (
              <div className="home-user-menu-panel" role="menu">
                <button type="button" role="menuitem" onClick={handleLogout}>Logout</button>
              </div>
            )}
          </div>
        </div>

        <section className="home-hero">
          <span className="home-hero-tag">GAP Certification Portal</span>
          <h2 className="home-hero-title">Welcome{user?.name ? `, ${user.name.split(" ")[0]}` : ""}</h2>
          <p className="home-hero-text">Manage firm details, soil testing, and plantation records in one place.</p>
        </section>

        {toast && <div className="home-toast" role="status">{toast}<button type="button" onClick={() => setToast("")} aria-label="Dismiss message">×</button></div>}

        <section className="home-summary" aria-label="Firm record summary">
          <article className="summary-tile">
            <span className="summary-label">Firm records</span>
            <strong>{loading ? "—" : firms.length}</strong>
            <small>Saved to your account</small>
          </article>
          <article className="summary-tile">
            <span className="summary-label">Latest submission</span>
            <strong className="summary-date">{latestFirm ? new Date(latestFirm.createdAt).toLocaleDateString() : "—"}</strong>
            <small>{latestFirm ? "Most recently entered firm" : "No submissions yet"}</small>
          </article>
          <article className="summary-tile">
            <span className="summary-label">Information sections</span>
            <strong>{latestFirm ? `${completedSections} / ${informationSections.length}` : "3"}</strong>
            <small>Firm history, soil, and plantation</small>
          </article>
        </section>

        <section className="home-data-section">
          <div className="home-section-heading">
            <div>
              <span className="home-section-eyebrow">Your workspace</span>
              <h2>Information sections</h2>
            </div>
            <p>Open a section to enter or continue a firm record. Status uses your latest submission.</p>
          </div>
          <div className="home-actions">
            {informationSections.map((section) => {
              const status = sectionStatus(section, latestFirm);
              const active = wizard && !wizard.firm && wizard.step === section.step;
              return (
                <button
                  type="button"
                  className={`home-action${active ? " active" : ""}`}
                  key={section.title}
                  onClick={() => openNewRecord(section)}
                  aria-expanded={Boolean(active)}
                >
                  <span className="home-action-icon"><SectionIcon name={section.icon} /></span>
                  <span className="home-action-body">
                    <span className="home-action-title">{section.title}</span>
                    <span className="home-action-text">{section.description}</span>
                    <span className={`section-status section-status--${status}`}>
                      {status === "done" ? "Complete" : status === "in-progress" ? "In progress" : "Not started"}
                    </span>
                  </span>
                  <svg className={`home-chevron${active ? " open" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>
              );
            })}
          </div>
        </section>

        {wizard && (
          <section className="home-content home-editor" id="firm-editor">
            <div className="home-editor-heading">
              <div>
                <span className="home-content-title">{wizard.title}</span>
                {wizard.firm && <small>Editing firm {wizard.firm.firmLineNumber}</small>}
              </div>
              <button type="button" className="home-editor-close" onClick={() => setWizard(null)} aria-label="Close firm editor">×</button>
            </div>
            <FirmHistory
              key={wizard.firm?._id || `new-${wizard.step}`}
              initialStep={wizard.step}
              initialFirm={wizard.firm}
              onSaved={handleSave}
            />
          </section>
        )}

        <section className="home-records">
          <div className="home-section-heading">
            <div>
              <span className="home-section-eyebrow">Your submissions</span>
              <h2>Saved firm records</h2>
            </div>
            <label className="home-search">
              <span className="sr-only">Search firm records</span>
              <input
                type="search"
                placeholder="Search firms…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </div>

          {loadError && <p className="home-record-error" role="alert">{loadError}<button type="button" onClick={loadFirms}>Retry</button></p>}
          {loading ? (
            <div className="home-skeletons" aria-label="Loading firm records">
              <span /><span /><span />
            </div>
          ) : firms.length === 0 ? (
            <div className="home-empty-state">
              <strong>No firm records yet</strong>
              <p>Choose an information section above to start your first firm record.</p>
            </div>
          ) : filteredFirms.length === 0 ? (
            <div className="home-empty-state"><strong>No matches</strong><p>Try a different firm name, line number, or location.</p></div>
          ) : (
            <div className="home-table-wrap">
              <table className="home-record-table">
                <thead>
                  <tr><th>Firm line no.</th><th>Mouza</th><th>District</th><th>Submitted</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {filteredFirms.map((firm) => (
                    <tr key={firm._id}>
                      <td data-label="Firm line no.">{firm.firmLineNumber}</td>
                      <td data-label="Mouza">{firm.firmMouza}</td>
                      <td data-label="District">{firm.district}</td>
                      <td data-label="Submitted">{firm.createdAt ? new Date(firm.createdAt).toLocaleDateString() : "—"}</td>
                      <td data-label="Actions">
                        <div className="record-actions">
                          <button type="button" onClick={() => openDetails(firm)}>Details</button>
                          <button type="button" onClick={() => openPdf(firm, true)}>PDF</button>
                          <button type="button" onClick={() => openEdit(firm)}>Edit</button>
                          <button type="button" className="record-delete" onClick={() => setDeleteTarget(firm)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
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

      {detailTarget && (
        <div
          className="home-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDetailTarget(null);
          }}
        >
          <section className="home-detail-modal" role="dialog" aria-modal="true" aria-labelledby="record-detail-title">
            <header className="home-detail-header">
              <div>
                <span className="home-section-eyebrow">Submitted firm record</span>
                <h2 id="record-detail-title">{detailTarget.firmMouza || "Firm details"}</h2>
                <p>
                  Line no. {detailTarget.firmLineNumber || "—"}
                  {detailTarget.createdAt && ` · Submitted ${new Date(detailTarget.createdAt).toLocaleDateString()}`}
                </p>
              </div>
              <button type="button" className="home-detail-close" onClick={() => setDetailTarget(null)} aria-label="Close record details">×</button>
            </header>

            <nav className="home-detail-tabs" role="tablist" aria-label="Submitted information sections">
              {recordDetailSections.map((section, index) => (
                <button
                  type="button"
                  role="tab"
                  id={`record-tab-${index}`}
                  aria-selected={detailSection === index}
                  aria-controls="record-detail-panel"
                  className={detailSection === index ? "active" : ""}
                  key={section.title}
                  onClick={() => setDetailSection(index)}
                >
                  {section.title}
                </button>
              ))}
            </nav>

            <dl
              className="home-detail-grid"
              role="tabpanel"
              id="record-detail-panel"
              aria-labelledby={`record-tab-${detailSection}`}
            >
              {recordDetailSections[detailSection].fields.map(([label, path]) => {
                const value = getValue(detailTarget, path);
                const isSafeUrl = path === "firmLayout" && typeof value === "string" && /^https?:\/\//i.test(value);
                return (
                  <div className="home-detail-item" key={path}>
                    <dt>{label}</dt>
                    <dd>
                      {isSafeUrl
                        ? <a href={value} target="_blank" rel="noreferrer">Open uploaded layout</a>
                        : displayRecordValue(value)}
                    </dd>
                  </div>
                );
              })}
            </dl>

            <footer className="home-detail-footer">
              <button type="button" className="detail-secondary" onClick={() => openPdf(detailTarget, true)}>Download PDF</button>
              <button type="button" className="detail-primary" onClick={() => { openEdit(detailTarget); setDetailTarget(null); }}>Edit record</button>
            </footer>
          </section>
        </div>
      )}

      {deleteTarget && (
        <div className="home-modal-backdrop" role="presentation">
          <section className="home-delete-modal" role="dialog" aria-modal="true" aria-labelledby="delete-title">
            <h2 id="delete-title">Delete firm record?</h2>
            <p>Firm {deleteTarget.firmLineNumber} will be permanently removed from your submissions.</p>
            <div>
              <button type="button" className="modal-cancel" onClick={() => setDeleteTarget(null)} disabled={deleting}>Cancel</button>
              <button type="button" className="modal-confirm" onClick={handleDelete} disabled={deleting}>
                {deleting ? "Deleting…" : "Delete record"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
