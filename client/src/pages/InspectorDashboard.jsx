import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import inspectorApi, { clearInspectorToken } from "../inspectorApi.js";
import { extraCards } from "./firmHistoryCards.js";
import "./InspectorDashboard.css";

const plotGroups = [
  {
    title: "Firm history",
    keys: [
      "firmLineNumber", "firmMouza", "firmBoundary", "union", "upzilla", "district",
      "nearbyFirmsDescription", "nearbyHazardous", "fmpOrIcs", "firmEstablishmentYear",
      "firmOwnership", "landAreaDecimals", "soilType", "productionType", "cropsProduced",
      "numberOfTreesOrGardens", "firmLayout",
    ],
  },
  { title: "Soil testing", keys: ["soilNutrients", "phTest", "soilSalinity", "soilMore"] },
  {
    title: "Plantation and sowing",
    keys: [
      "purchasedSeedQty", "sellerName", "sellerAddress", "purchaseDate", "price", "varietyName",
      "germinationRate", "purityRate", "healthyStatus", "sowerName", "sowingDate", "sowingDistance",
      "seedNeededPerDecimal", "suggestorName",
    ],
  },
  ...extraCards.map(({ key, title }) => ({ title, keys: [key] })),
];

const isEmpty = (value) => {
  if (Array.isArray(value)) return value.length === 0 || value.every(isEmpty);
  if (value && typeof value === "object") {
    return Object.entries(value).every(([key, child]) =>
      ["_id", "__v", "user"].includes(key) || isEmpty(child),
    );
  }
  return value === undefined || value === null || String(value).trim() === "";
};

const labelFor = (key) => key
  .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
  .replace(/^./, (character) => character.toUpperCase());

const isCloudinaryImage = (value) =>
  typeof value === "string" &&
  /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\//.test(value);

function RecordValue({ value, fieldName = "" }) {
  if (isEmpty(value)) return <span className="inspector-empty">Not recorded</span>;
  if (Array.isArray(value)) {
    if (value.every((item) => item === null || ["string", "number", "boolean"].includes(typeof item))) {
      return <span>{value.filter((item) => item !== null).join(", ")}</span>;
    }
    return (
      <div className="inspector-record-list">
        {value.map((item, index) => (
          <div className="inspector-record-item" key={item?._id || index}>
            <strong>Record {index + 1}</strong>
            <RecordValue value={item} />
          </div>
        ))}
      </div>
    );
  }
  if (value && typeof value === "object") {
    return (
      <dl className="inspector-data-list">
        {Object.entries(value)
          .filter(([key, child]) => !["_id", "__v", "user"].includes(key) && !isEmpty(child))
          .map(([key, child]) => (
            <div key={key}>
              <dt>{labelFor(key)}</dt>
              <dd><RecordValue value={child} fieldName={key} /></dd>
            </div>
          ))}
      </dl>
    );
  }
  if (fieldName === "firmLayout" && isCloudinaryImage(value)) {
    return <a href={value} target="_blank" rel="noopener noreferrer"><img className="inspector-layout-image" src={value} alt="Farm layout" /></a>;
  }
  return <span>{String(value)}</span>;
}

function InspectionNotes({ plotId }) {
  const navigate = useNavigate();
  const [notes, setNotes] = useState([]);
  const [noteText, setNoteText] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    inspectorApi.get(`/inspector/plots/${plotId}/notes`)
      .then(({ data }) => {
        if (active) setNotes(data.notes);
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.response?.status === 401) {
          clearInspectorToken();
          navigate("/inspector/login", { replace: true });
          return;
        }
        setError(requestError.response?.data?.message || "Unable to load inspection notes.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [navigate, plotId]);

  const addNote = async (event) => {
    event.preventDefault();
    const note = noteText.trim();
    if (!note) return;
    setSaving(true);
    setError("");
    try {
      const { data } = await inspectorApi.post(`/inspector/plots/${plotId}/notes`, { note });
      setNotes((current) => [data.note, ...current]);
      setNoteText("");
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        clearInspectorToken();
        navigate("/inspector/login", { replace: true });
        return;
      }
      setError(requestError.response?.data?.message || "Unable to save inspection note.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="inspector-notes">
      <h4>Inspection notes</h4>
      <form onSubmit={addNote}>
        <label htmlFor={`inspection-note-${plotId}`}>Add a note (saved as an audit record)</label>
        <textarea
          id={`inspection-note-${plotId}`}
          value={noteText}
          onChange={(event) => setNoteText(event.target.value)}
          maxLength={5000}
          rows={4}
          required
        />
        <button type="submit" disabled={saving || !noteText.trim()}>
          {saving ? "Saving…" : "Add note"}
        </button>
      </form>
      {error && <p className="inspector-error" role="alert">{error}</p>}
      {loading ? <p className="inspector-muted">Loading notes…</p> : (
        notes.length ? (
          <ol className="inspector-note-list">
            {notes.map((note) => (
              <li key={note._id}>
                <p>{note.note}</p>
                <small>
                  {note.inspector?.name || "Inspector"} · {new Date(note.createdAt).toLocaleString()}
                </small>
              </li>
            ))}
          </ol>
        ) : <p className="inspector-muted">No inspection notes yet.</p>
      )}
    </section>
  );
}

export default function InspectorDashboard() {
  const navigate = useNavigate();
  const [inspector, setInspector] = useState(null);
  const [farmerIdSearch, setFarmerIdSearch] = useState("");
  const [gapFilter, setGapFilter] = useState("all");
  const [farmers, setFarmers] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [openingFarmerId, setOpeningFarmerId] = useState("");
  const [selectedFarmer, setSelectedFarmer] = useState(null);
  const [error, setError] = useState("");
  const pageSize = 20;

  useEffect(() => {
    let active = true;
    Promise.all([
      inspectorApi.get("/inspector/me"),
      inspectorApi.get("/inspector/farmers", { params: { page: 1, limit: pageSize, gap: "all" } }),
    ])
      .then(([identityResponse, farmersResponse]) => {
        if (!active) return;
        setInspector(identityResponse.data.inspector);
        setFarmers(farmersResponse.data.farmers);
        setTotal(farmersResponse.data.total);
        setPage(1);
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.response?.status === 401) {
          clearInspectorToken();
          navigate("/inspector/login", { replace: true });
          return;
        }
        setError(requestError.response?.data?.message || "Unable to load the inspector dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  const loadFarmers = async (nextPage = 1) => {
    setLoading(true);
    setError("");
    setSelectedFarmer(null);
    try {
      const { data } = await inspectorApi.get("/inspector/farmers", {
        params: {
          farmerId: farmerIdSearch.trim(),
          gap: gapFilter,
          page: nextPage,
          limit: pageSize,
        },
      });
      setFarmers(data.farmers);
      setTotal(data.total);
      setPage(data.page);
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        clearInspectorToken();
        navigate("/inspector/login", { replace: true });
        return;
      }
      setError(requestError.response?.data?.message || "Unable to search farmer records.");
    } finally {
      setLoading(false);
    }
  };

  const openFarmer = async (farmer) => {
    setDetailLoading(true);
    setOpeningFarmerId(farmer._id);
    setSelectedFarmer(null);
    setError("");
    try {
      const { data } = await inspectorApi.get(`/inspector/farmers/${farmer._id}/plots`);
      setSelectedFarmer(data);
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        clearInspectorToken();
        navigate("/inspector/login", { replace: true });
        return;
      }
      setError(requestError.response?.data?.message || "Unable to load farmer records.");
    } finally {
      setDetailLoading(false);
      setOpeningFarmerId("");
    }
  };

  const logout = () => {
    clearInspectorToken();
    navigate("/inspector/login", { replace: true });
  };

  return (
    <main className="inspector-page">
      <header className="inspector-header">
        <div>
          <span className="inspector-eyebrow">PARTNER · INSPECTOR PORTAL</span>
          <h1>Farmer records &amp; inspections</h1>
          <p>Review farm records and add inspection notes. Farmer data is read-only here.</p>
        </div>
        <div className="inspector-account">
          <span>{inspector?.name || "Inspector"}</span>
          <button type="button" onClick={logout}>Sign out</button>
        </div>
      </header>

      <section className="inspector-panel">
        <form
          className="inspector-search"
          onSubmit={(event) => {
            event.preventDefault();
            loadFarmers(1);
          }}
        >
          <label>
            Search Farmer ID
            <input
              value={farmerIdSearch}
              onChange={(event) => setFarmerIdSearch(event.target.value)}
              placeholder="Enter all or part of a Farmer ID"
              maxLength={100}
            />
          </label>
          <label>
            Review gap
            <select value={gapFilter} onChange={(event) => setGapFilter(event.target.value)}>
              <option value="all">All farmers</option>
              <option value="missing-soil-test">Missing soil test</option>
              <option value="phi-review">PHI review needed</option>
            </select>
          </label>
          <button type="submit" disabled={loading}>Search</button>
        </form>
        <p className="inspector-filter-help">
          Soil-test gaps flag plots where nutrients, pH, or salinity is not marked “Yes”.
          PHI review flags a recorded spray with no PHI answer, or PHI marked “No”; it does not calculate a pesticide-specific safety interval.
        </p>
      </section>

      {error && <p className="inspector-error" role="alert">{error}</p>}
      {loading ? <div className="inspector-loading" role="status">Loading farmer records…</div> : (
        <section className="inspector-panel">
          <div className="inspector-list-heading">
            <h2>Farmers</h2>
            <span>{total} result{total === 1 ? "" : "s"}</span>
          </div>
          {farmers.length ? (
            <div className="inspector-farmer-list">
              {farmers.map((farmer) => (
                <article className="inspector-farmer" key={farmer._id}>
                  {farmer.farmerPhoto
                    ? <img src={farmer.farmerPhoto} alt="" />
                    : <div className="inspector-avatar" aria-hidden="true">{farmer.name?.slice(0, 1) || "F"}</div>}
                  <div className="inspector-farmer-info">
                    <strong>{farmer.name}</strong>
                    <span>Farmer ID: {farmer.farmerId || "Not provided"}</span>
                    <span>{farmer.groupName} · {farmer.plotCount} plot{farmer.plotCount === 1 ? "" : "s"}</span>
                    <div className="inspector-badges">
                      {farmer.gapCounts["missing-soil-test"] > 0 && (
                        <span className="inspector-badge inspector-badge--warning">
                          Soil test gaps: {farmer.gapCounts["missing-soil-test"]}
                        </span>
                      )}
                      {farmer.gapCounts["phi-review"] > 0 && (
                        <span className="inspector-badge inspector-badge--danger">
                          PHI review: {farmer.gapCounts["phi-review"]}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openFarmer(farmer)}
                    disabled={detailLoading}
                  >
                    {openingFarmerId === farmer._id ? "Opening…" : "View plots"}
                  </button>
                </article>
              ))}
            </div>
          ) : <p className="inspector-muted">No farmers match these filters.</p>}
          {total > pageSize && (
            <nav className="inspector-pagination" aria-label="Farmer list pages">
              <button type="button" onClick={() => loadFarmers(page - 1)} disabled={page <= 1 || loading}>Previous</button>
              <span>Page {page} of {Math.ceil(total / pageSize)}</span>
              <button type="button" onClick={() => loadFarmers(page + 1)} disabled={page * pageSize >= total || loading}>Next</button>
            </nav>
          )}
        </section>
      )}

      {detailLoading && <div className="inspector-loading" role="status">Loading farmer plots and records…</div>}
      {selectedFarmer && (
        <section className="inspector-panel inspector-detail">
          <div className="inspector-profile">
            {selectedFarmer.farmer.farmerPhoto && (
              <img src={selectedFarmer.farmer.farmerPhoto} alt={`${selectedFarmer.farmer.name} portrait`} />
            )}
            <div>
              <span className="inspector-eyebrow">FARMER PROFILE</span>
              <h2>{selectedFarmer.farmer.name}</h2>
              <p>Farmer ID: <strong>{selectedFarmer.farmer.farmerId}</strong></p>
              <p>{selectedFarmer.farmer.groupName} · {selectedFarmer.farmer.mobile} · {selectedFarmer.farmer.email}</p>
              <p>Present address: {Object.values(selectedFarmer.farmer.presentAddress || {}).filter(Boolean).join(", ")}</p>
            </div>
          </div>
          <h3>Plots ({selectedFarmer.plots.length})</h3>
          {selectedFarmer.plots.length ? selectedFarmer.plots.map((plot) => (
            <details className="inspector-plot" key={plot._id}>
              <summary>
                <strong>Plot {plot.plotNumber || "—"}</strong>
                <span>{plot.cropsProduced || "Farm plot"} · {plot.district || "District not recorded"}</span>
                {plot.gaps.map((gap) => (
                  <span className={`inspector-badge ${gap.code === "phi-review" ? "inspector-badge--danger" : "inspector-badge--warning"}`} key={gap.code}>
                    {gap.label}
                  </span>
                ))}
              </summary>
              <div className="inspector-plot-body">
                <p className="inspector-muted">
                  Created {plot.createdAt ? new Date(plot.createdAt).toLocaleDateString() : "date not recorded"}
                  {plot.updatedAt ? ` · Updated ${new Date(plot.updatedAt).toLocaleDateString()}` : ""}
                </p>
                {plot.gaps.length > 0 && (
                  <ul className="inspector-gap-details">
                    {plot.gaps.map((gap) => <li key={gap.code}><strong>{gap.label}:</strong> {gap.details.join(", ")}</li>)}
                  </ul>
                )}
                <div className="inspector-record-sections">
                  {plotGroups.map((group) => {
                    const fields = group.keys
                      .filter((key) => Object.prototype.hasOwnProperty.call(plot, key))
                      .filter((key) => !isEmpty(plot[key]));
                    if (!fields.length) return null;
                    return (
                      <details key={group.title}>
                        <summary>{group.title}</summary>
                        <dl className="inspector-data-list">
                          {fields.map((key) => (
                            <div key={key}>
                              <dt>{labelFor(key)}</dt>
                              <dd><RecordValue value={plot[key]} fieldName={key} /></dd>
                            </div>
                          ))}
                        </dl>
                      </details>
                    );
                  })}
                </div>
                <InspectionNotes key={plot._id} plotId={plot._id} />
              </div>
            </details>
          )) : <p className="inspector-muted">No plots have been added to this farmer account.</p>}
        </section>
      )}
    </main>
  );
}
