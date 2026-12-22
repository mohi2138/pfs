import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import QRCode from "qrcode";
import api from "../api.js";
import { useLang } from "../LanguageContext.js";
import "./Delivery.css";

// Vegetables of a plot. Main source: the crop names in the Harvest Management card (Card 11),
// each with its latest harvest date. Card 1 "Crops produced" (comma separated) is added too.
const cropsOfPlot = (plot) => {
  if (!plot) return [];
  const crops = new Map(); // lower-case name -> { name, harvestDate }
  const add = (rawName, harvestDate) => {
    const name = String(rawName || "").trim();
    if (!name) return;
    const key = name.toLowerCase();
    const known = crops.get(key) || { name, harvestDate: "" };
    if (harvestDate && harvestDate > known.harvestDate) known.harvestDate = harvestDate;
    crops.set(key, known);
  };
  (plot.harvestMgmt?.crops || []).forEach((row) => add(row?.crop, String(row?.harvestDate || "")));
  String(plot.cropsProduced || "")
    .split(/[,،;\n]+/)
    .forEach((name) => add(name, ""));
  return [...crops.values()];
};

const todayIso = () => {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 10);
};

// The QR must open on a phone, so it always points to the public site, never to localhost.
// Set VITE_PUBLIC_URL (e.g. https://pfs-xuxb.onrender.com) to change it; on the live site the current address is used.
const PUBLIC_SITE_URL = (import.meta.env.VITE_PUBLIC_URL || "https://pfs-xuxb.onrender.com").replace(/\/+$/, "");
const isLocalHost = /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.)/.test(window.location.hostname);
const scanUrl = (code) => `${isLocalHost ? PUBLIC_SITE_URL : window.location.origin}/scan/${code}`;

const statusOf = (shipment) => shipment?.status || "active";

function Label({ shipment }) {
  const { t, date } = useLang();
  const [qr, setQr] = useState("");
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(scanUrl(shipment.code), { width: 360, margin: 1, errorCorrectionLevel: "M" })
      .then((url) => !cancelled && setQr(url))
      .catch(() => !cancelled && setQr(""));
    return () => {
      cancelled = true;
    };
  }, [shipment.code]);

  const status = statusOf(shipment);
  return (
    <div className={`dl-label${status !== "active" ? " dl-label--void" : ""}`}>
      <div className="dl-label-head">{t("PARTNER · Scan to verify")}</div>
      {status !== "active" && (
        <div className="dl-label-void">{status === "recalled" ? t("RECALLED — do not use") : t("CANCELLED — not valid")}</div>
      )}
      {qr ? <img className="dl-label-qr" src={qr} alt={`QR code ${shipment.code}`} /> : <div className="dl-label-qr" />}
      <div className="dl-label-code">{shipment.code}</div>
      <dl className="dl-label-info">
        <div>
          <dt>{t("Plot")}</dt>
          <dd>{shipment.plotNumber ? t("Plot {n}", { n: shipment.plotNumber }) : "—"}</dd>
        </div>
        <div>
          <dt>{t("Product")}</dt>
          <dd>{shipment.crop}</dd>
        </div>
        <div>
          <dt>{t("Quantity")}</dt>
          <dd>{t("{n} kg", { n: shipment.quantityKg })}</dd>
        </div>
        <div>
          <dt>{t("Harvested")}</dt>
          <dd>{date(shipment.harvestDate)}</dd>
        </div>
        {shipment.producer?.name && (
          <div>
            <dt>{t("Producer")}</dt>
            <dd>{shipment.producer.name}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

export default function Delivery() {
  const { t, num, date } = useLang();
  const [searchParams] = useSearchParams();
  const [plots, setPlots] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [plotId, setPlotId] = useState(searchParams.get("plot") || "");
  const [crop, setCrop] = useState("");
  const [customCrop, setCustomCrop] = useState(false);
  const [quantity, setQuantity] = useState("");
  const [harvestDate, setHarvestDate] = useState(todayIso());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [label, setLabel] = useState(null);
  const [balances, setBalances] = useState({ id: "", rows: [] });
  // cancel / recall panel
  const [action, setAction] = useState(null); // { code, type: "cancelled" | "recalled" }
  const [reason, setReason] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionSaving, setActionSaving] = useState(false);

  useEffect(() => {
    Promise.all([api.get("/firms"), api.get("/shipments")])
      .then(([firmsRes, shipmentsRes]) => {
        setPlots(firmsRes.data);
        setShipments(shipmentsRes.data);
      })
      .catch(() =>
        setLoadError("Unable to load your plots. The server may be waking up, please refresh in a moment."),
      )
      .finally(() => setLoading(false));
  }, []);

  // kg harvested / already labelled / still available, per vegetable of the selected plot
  const loadBalance = useCallback((id) => {
    if (!id) return Promise.resolve();
    return api
      .get(`/firms/${id}/balance`)
      .then((response) => setBalances({ id, rows: response.data }))
      .catch(() => setBalances({ id, rows: [] }));
  }, []);

  useEffect(() => {
    loadBalance(plotId);
  }, [plotId, loadBalance]);

  const plot = plots.find((item) => item._id === plotId) || null;
  const crops = useMemo(() => cropsOfPlot(plot), [plot]);
  const balanceRows = balances.id === plotId ? balances.rows : [];
  const balanceOf = (name) => balanceRows.find((row) => row.crop.trim().toLowerCase() === String(name).trim().toLowerCase());
  const currentBalance = crop ? balanceOf(crop) : null;
  const showCropInput = customCrop || (plot && crops.length === 0);

  const choosePlot = (id) => {
    setPlotId(id);
    setCrop("");
    setCustomCrop(false);
    setLabel(null);
    setError("");
  };

  const chooseCrop = (value) => {
    if (value === "__other") {
      setCustomCrop(true);
      setCrop("");
      return;
    }
    setCustomCrop(false);
    setCrop(value);
    // Use the harvest date saved for this vegetable in the Harvest Management card (still editable)
    const picked = crops.find((item) => item.name === value);
    if (picked?.harvestDate && picked.harvestDate <= todayIso()) setHarvestDate(picked.harvestDate);
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!plot) return setError(t("Select a plot."));
    if (!crop.trim()) return setError(t("Select or enter the vegetable."));
    if (!(Number(quantity) > 0)) return setError(t("Enter a quantity in kg greater than 0."));
    if (!harvestDate) return setError(t("Select the harvest date."));
    if (harvestDate > todayIso()) return setError(t("Harvest date cannot be in the future."));
    if (currentBalance && Number(quantity) > currentBalance.availableKg) {
      return setError(
        t("Only {available} kg of {crop} is left to label (harvested {harvested} kg, already labelled {labelled} kg).", {
          available: num(currentBalance.availableKg),
          crop: crop.trim(),
          harvested: num(currentBalance.harvestedKg),
          labelled: num(currentBalance.labelledKg),
        }),
      );
    }

    setSaving(true);
    try {
      const { data } = await api.post("/shipments", {
        firmId: plot._id,
        crop: crop.trim(),
        quantity: Number(quantity),
        harvestDate,
      });
      setLabel(data);
      setShipments((current) => [data, ...current]);
      setQuantity("");
      loadBalance(plot._id);
    } catch (err) {
      const data = err.response?.data;
      if (data?.code === "NO_HARVEST_RECORD") {
        setError(t("No harvest yield is recorded for {crop} in this plot. Add the yield (kg) in the Harvest Management card first.", { crop: crop.trim() }));
      } else if (data?.code === "OVER_HARVEST") {
        setError(
          t("Only {available} kg of {crop} is left to label (harvested {harvested} kg, already labelled {labelled} kg).", {
            available: num(data.availableKg),
            crop: crop.trim(),
            harvested: num(data.harvestedKg),
            labelled: num(data.labelledKg),
          }),
        );
      } else {
        setError(data?.message ? t(data.message) : t("Unable to create the label. Please try again."));
      }
    } finally {
      setSaving(false);
    }
  };

  const openAction = (code, type) => {
    setAction({ code, type });
    setReason("");
    setActionError("");
  };

  const submitAction = async (event) => {
    event.preventDefault();
    if (reason.trim().length < 3) return setActionError(t("Write a reason (3 to 300 characters)."));
    setActionSaving(true);
    setActionError("");
    try {
      const { data } = await api.post(`/shipments/${action.code}/status`, { status: action.type, reason: reason.trim() });
      const apply = (item) => (item && item.code === data.code ? { ...item, ...data } : item);
      setShipments((current) => current.map(apply));
      setLabel((current) => apply(current));
      if (plotId) loadBalance(plotId);
      setAction(null);
    } catch (err) {
      setActionError(err.response?.data?.message ? t(err.response.data.message) : t("Unable to update the label."));
    } finally {
      setActionSaving(false);
    }
  };

  const statusText = { active: t("Active"), cancelled: t("Cancelled"), recalled: t("Recalled") };

  return (
    <div className="dl-page">
      <div className="dl-card">
        <div className="dl-stripe" />
        <header className="dl-header">
          <div>
            <h1>{t("Delivery & QR label")}</h1>
            <p>{t("Choose what you are sending, create the label, print it and stick it on the package.")}</p>
          </div>
          <Link className="dl-back" to="/home">
            ← {t("Back to home")}
          </Link>
        </header>

        {loading && <p className="dl-note">{t("Loading your plots…")}</p>}
        {loadError && (
          <p className="dl-error" role="alert">
            {t(loadError)}
          </p>
        )}

        {!loading && !loadError && plots.length === 0 && (
          <p className="dl-note">{t("You have no plots yet. Go back and add a plot with its 19 cards first.")}</p>
        )}

        {!loading && !loadError && plots.length > 0 && (
          <div className="dl-body">
            <form className="dl-form" onSubmit={submit}>
              <label className="dl-field">
                <span>1. {t("Plot")}</span>
                <select value={plotId} onChange={(e) => choosePlot(e.target.value)}>
                  <option value="">{t("Select a plot…")}</option>
                  {plots.map((item) => (
                    <option key={item._id} value={item._id}>
                      {t("Plot {n}", { n: item.plotNumber })} — {item.firmLineNumber}, {item.firmMouza}
                    </option>
                  ))}
                </select>
              </label>

              <label className="dl-field">
                <span>2. {t("Vegetable")}</span>
                {showCropInput ? (
                  <input
                    type="text"
                    maxLength={80}
                    value={crop}
                    placeholder={plot ? t("Type the vegetable name") : t("Select a plot first")}
                    disabled={!plot}
                    onChange={(e) => setCrop(e.target.value)}
                  />
                ) : (
                  <select value={crop} disabled={!plot} onChange={(e) => chooseCrop(e.target.value)}>
                    <option value="">{plot ? t("Select a vegetable…") : t("Select a plot first")}</option>
                    {crops.map((item) => (
                      <option key={item.name} value={item.name}>
                        {item.name}
                        {item.harvestDate ? ` — ${t("harvested {date}", { date: date(item.harvestDate) })}` : ""}
                        {!balanceOf(item.name) && balances.id === plotId ? ` — ${t("no harvest yield recorded")}` : ""}
                      </option>
                    ))}
                    {plot && <option value="__other">{t("Other (type it)…")}</option>}
                  </select>
                )}
                {plot && customCrop && crops.length > 0 && (
                  <button
                    type="button"
                    className="dl-linkbtn"
                    onClick={() => {
                      setCustomCrop(false);
                      setCrop("");
                    }}
                  >
                    {t("Pick from this plot's crops instead")}
                  </button>
                )}
              </label>

              {currentBalance ? (
                <p className="dl-balance" role="status">
                  {t("Harvested")}: <strong>{t("{n} kg", { n: currentBalance.harvestedKg })}</strong> · {t("Already labelled")}:{" "}
                  <strong>{t("{n} kg", { n: currentBalance.labelledKg })}</strong> · {t("Available")}:{" "}
                  <strong>{t("{n} kg", { n: currentBalance.availableKg })}</strong>
                </p>
              ) : (
                crop &&
                balances.id === plotId && (
                  <p className="dl-balance dl-balance--warn" role="status">
                    {t("No harvest yield is recorded for {crop} in this plot. Add the yield (kg) in the Harvest Management card first.", { crop })}
                  </p>
                )
              )}

              <div className="dl-row">
                <label className="dl-field">
                  <span>3. {t("Quantity (kg)")}</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </label>
                <label className="dl-field">
                  <span>
                    4. {t("Harvest date")} <small>({t("filled from Harvest Management card")})</small>
                  </span>
                  <input type="date" max={todayIso()} value={harvestDate} onChange={(e) => setHarvestDate(e.target.value)} />
                </label>
              </div>

              {error && (
                <p className="dl-error" role="alert">
                  {error}
                </p>
              )}
              <button className="dl-submit" type="submit" disabled={saving}>
                {saving ? t("Creating…") : t("Create QR label")}
              </button>
            </form>

            <div className="dl-preview">
              {label ? (
                <>
                  <Label shipment={label} />
                  {statusOf(label) === "active" && (
                    <button type="button" className="dl-print" onClick={() => window.print()}>
                      {t("Print label")}
                    </button>
                  )}
                  <p className="dl-hint">
                    {t("The QR code opens a page with this plot's records. Once printed it stays valid, so keep this label's code.")}
                  </p>
                </>
              ) : (
                <div className="dl-placeholder">{t("Your label will appear here after you press “Create QR label”.")}</div>
              )}
            </div>
          </div>
        )}

        {shipments.length > 0 && (
          <section className="dl-history">
            <h2>{t("Labels you created")}</h2>
            <div className="dl-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t("Code")}</th>
                    <th>{t("Plot")}</th>
                    <th>{t("Vegetable")}</th>
                    <th>{t("Kg")}</th>
                    <th>{t("Harvest")}</th>
                    <th>{t("Status")}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {shipments.map((item) => {
                    const status = statusOf(item);
                    return (
                      <tr key={item.code}>
                        <td>
                          <strong>{item.code}</strong>
                        </td>
                        <td>{item.plotNumber ? t("Plot {n}", { n: item.plotNumber }) : "—"}</td>
                        <td>{item.crop}</td>
                        <td>{num(item.quantityKg)}</td>
                        <td>{date(item.harvestDate)}</td>
                        <td>
                          <span className={`dl-badge dl-badge--${status}`}>{statusText[status]}</span>
                          {item.statusReason && <div className="dl-reason">{item.statusReason}</div>}
                        </td>
                        <td className="dl-actions">
                          <button
                            type="button"
                            className="dl-linkbtn"
                            onClick={() => {
                              setLabel(item);
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                          >
                            {status === "active" ? t("Show / print") : t("Show")}
                          </button>
                          {status === "active" && (
                            <>
                              <button type="button" className="dl-linkbtn" onClick={() => openAction(item.code, "cancelled")}>
                                {t("Cancel label")}
                              </button>
                              <button type="button" className="dl-linkbtn dl-linkbtn--danger" onClick={() => openAction(item.code, "recalled")}>
                                {t("Recall")}
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {action && (
              <form className="dl-actionpanel" onSubmit={submitAction}>
                <h3>
                  {action.type === "recalled" ? t("Recall label {code}", { code: action.code }) : t("Cancel label {code}", { code: action.code })}
                </h3>
                <p>
                  {action.type === "recalled"
                    ? t("Use recall for a safety or quality problem. Anyone who scans this label will see a red warning. The kg stay counted as sold.")
                    : t("Use cancel for a label made by mistake. It becomes invalid and its kg become available again.")}{" "}
                  {t("This cannot be undone.")}
                </p>
                <label className="dl-field">
                  <span>{t("Reason")}</span>
                  <textarea rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
                </label>
                {actionError && (
                  <p className="dl-error" role="alert">
                    {actionError}
                  </p>
                )}
                <div className="dl-actionpanel-buttons">
                  <button type="submit" className="dl-submit" disabled={actionSaving}>
                    {actionSaving ? t("Saving…") : action.type === "recalled" ? t("Confirm recall") : t("Confirm cancel")}
                  </button>
                  <button type="button" className="dl-back" onClick={() => setAction(null)}>
                    {t("Close")}
                  </button>
                </div>
              </form>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
