import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import QRCode from "qrcode";
import api from "../api.js";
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
    if (harvestDate && harvestDate > known.harvestDate)
      known.harvestDate = harvestDate;
    crops.set(key, known);
  };
  (plot.harvestMgmt?.crops || []).forEach((row) =>
    add(row?.crop, String(row?.harvestDate || "")),
  );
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
const PUBLIC_SITE_URL = (
  import.meta.env.VITE_PUBLIC_URL || "https://pfs-xuxb.onrender.com"
).replace(/\/+$/, "");
const isLocalHost = /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.)/.test(
  window.location.hostname,
);
const scanUrl = (code) =>
  `${isLocalHost ? PUBLIC_SITE_URL : window.location.origin}/scan/${code}`;

const formatDate = (iso) => {
  if (!iso) return "";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
};

function Label({ shipment }) {
  const [qr, setQr] = useState("");
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(scanUrl(shipment.code), {
      width: 360,
      margin: 1,
      errorCorrectionLevel: "M",
    })
      .then((url) => !cancelled && setQr(url))
      .catch(() => !cancelled && setQr(""));
    return () => {
      cancelled = true;
    };
  }, [shipment.code]);

  return (
    <div className="dl-label">
      <div className="dl-label-head">PARTNER · Scan to verify</div>
      {qr ? (
        <img
          className="dl-label-qr"
          src={qr}
          alt={`QR code ${shipment.code}`}
        />
      ) : (
        <div className="dl-label-qr" />
      )}
      <div className="dl-label-code">{shipment.code}</div>
      <dl className="dl-label-info">
        <div>
          <dt>Plot</dt>
          <dd>{shipment.plotNumber ? `Plot ${shipment.plotNumber}` : "—"}</dd>
        </div>
        <div>
          <dt>Product</dt>
          <dd>{shipment.crop}</dd>
        </div>
        <div>
          <dt>Quantity</dt>
          <dd>{shipment.quantityKg} kg</dd>
        </div>
        <div>
          <dt>Harvested</dt>
          <dd>{formatDate(shipment.harvestDate)}</dd>
        </div>
        {shipment.producer?.name && (
          <div>
            <dt>Producer</dt>
            <dd>{shipment.producer.name}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

export default function Delivery() {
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

  useEffect(() => {
    Promise.all([api.get("/firms"), api.get("/shipments")])
      .then(([firmsRes, shipmentsRes]) => {
        setPlots(firmsRes.data);
        setShipments(shipmentsRes.data);
      })
      .catch(() =>
        setLoadError(
          "Unable to load your plots. The server may be waking up, please refresh in a moment.",
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  const plot = plots.find((item) => item._id === plotId) || null;
  const crops = useMemo(() => cropsOfPlot(plot), [plot]);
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
    if (picked?.harvestDate && picked.harvestDate <= todayIso())
      setHarvestDate(picked.harvestDate);
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!plot) return setError("Select a plot.");
    if (!crop.trim()) return setError("Select or enter the vegetable.");
    if (!(Number(quantity) > 0))
      return setError("Enter a quantity in kg greater than 0.");
    if (!harvestDate) return setError("Select the harvest date.");
    if (harvestDate > todayIso())
      return setError("Harvest date cannot be in the future.");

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
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to create the label. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="dl-page">
      <div className="dl-card">
        <div className="dl-stripe" />
        <header className="dl-header">
          <div>
            <h1>Delivery &amp; QR label</h1>
            <p>
              Choose what you are sending, create the label, print it and stick
              it on the package.
            </p>
          </div>
          <Link className="dl-back" to="/home">
            ← Back to home
          </Link>
        </header>

        {loading && <p className="dl-note">Loading your plots…</p>}
        {loadError && (
          <p className="dl-error" role="alert">
            {loadError}
          </p>
        )}

        {!loading && !loadError && plots.length === 0 && (
          <p className="dl-note">
            You have no plots yet. Go back and add a plot with its 19 cards
            first.
          </p>
        )}

        {!loading && !loadError && plots.length > 0 && (
          <div className="dl-body">
            <form className="dl-form" onSubmit={submit}>
              <label className="dl-field">
                <span>1. Plot</span>
                <select
                  value={plotId}
                  onChange={(e) => choosePlot(e.target.value)}
                >
                  <option value="">Select a plot…</option>
                  {plots.map((item) => (
                    <option key={item._id} value={item._id}>
                      Plot {item.plotNumber} — {item.firmLineNumber},{" "}
                      {item.firmMouza}
                    </option>
                  ))}
                </select>
              </label>

              <label className="dl-field">
                <span>2. Vegetable</span>
                {showCropInput ? (
                  <input
                    type="text"
                    maxLength={80}
                    value={crop}
                    placeholder={
                      plot ? "Type the vegetable name" : "Select a plot first"
                    }
                    disabled={!plot}
                    onChange={(e) => setCrop(e.target.value)}
                  />
                ) : (
                  <select
                    value={crop}
                    disabled={!plot}
                    onChange={(e) => chooseCrop(e.target.value)}
                  >
                    <option value="">
                      {plot ? "Select a vegetable…" : "Select a plot first"}
                    </option>
                    {crops.map((item) => (
                      <option key={item.name} value={item.name}>
                        {item.name}
                        {item.harvestDate
                          ? ` — harvested ${formatDate(item.harvestDate)}`
                          : ""}
                      </option>
                    ))}
                    {plot && <option value="__other">Other (type it)…</option>}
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
                    Pick from this plot's crops instead
                  </button>
                )}
              </label>

              <div className="dl-row">
                <label className="dl-field">
                  <span>3. Quantity (kg)</span>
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
                    4. Harvest date{" "}
                    <small>(filled from Harvest Management card)</small>
                  </span>
                  <input
                    type="date"
                    max={todayIso()}
                    value={harvestDate}
                    onChange={(e) => setHarvestDate(e.target.value)}
                  />
                </label>
              </div>

              {error && (
                <p className="dl-error" role="alert">
                  {error}
                </p>
              )}
              <button className="dl-submit" type="submit" disabled={saving}>
                {saving ? "Creating…" : "Create QR label"}
              </button>
            </form>

            <div className="dl-preview">
              {label ? (
                <>
                  <Label shipment={label} />
                  <button
                    type="button"
                    className="dl-print"
                    onClick={() => window.print()}
                  >
                    Print label
                  </button>
                  <p className="dl-hint">
                    The QR code opens a page with this plot's records. Once
                    printed it stays valid, so keep this label's code.
                  </p>
                </>
              ) : (
                <div className="dl-placeholder">
                  Your label will appear here after you press “Create QR label”.
                </div>
              )}
            </div>
          </div>
        )}

        {shipments.length > 0 && (
          <section className="dl-history">
            <h2>Labels you created</h2>
            <div className="dl-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Plot</th>
                    <th>Vegetable</th>
                    <th>Kg</th>
                    <th>Harvest</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {shipments.map((item) => (
                    <tr key={item.code}>
                      <td>
                        <strong>{item.code}</strong>
                      </td>
                      <td>
                        {item.plotNumber ? `Plot ${item.plotNumber}` : "—"}
                      </td>
                      <td>{item.crop}</td>
                      <td>{item.quantityKg}</td>
                      <td>{formatDate(item.harvestDate)}</td>
                      <td>
                        <button
                          type="button"
                          className="dl-linkbtn"
                          onClick={() => {
                            setLabel(item);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                        >
                          Show / print
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
