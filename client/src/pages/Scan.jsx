import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import axios from "axios";
import { API_BASE } from "../api.js";
import { extraCards, soilMoreFields, hasFormContent } from "./firmHistoryCards.js";
import { useLang } from "../LanguageContext.js";
import "./Scan.css";

const f = (k, l, t = "text") => ({ k, l, t });
const testGroup = (k, l) => ({
  k, l, t: "group",
  fields: [f("status", "Tested?"), f("testDate", "Test date"), f("testedBy", "Tested by"), f("testingFee", "Testing fee"), f("otherMeasures", "Other measures")],
});

// Cards 1-3 (their labels are not in firmHistoryCards.js, which holds Cards 4-19)
const firstCards = [
  {
    title: "Firm History",
    fields: [
      f("firmLineNumber", "Firm line number"), f("firmMouza", "Firm mouza"), f("union", "Union"), f("upzilla", "Upzilla"), f("district", "District"),
      { k: "firmBoundary", l: "Firm boundary", t: "group", fields: [f("east", "East"), f("west", "West"), f("north", "North"), f("south", "South")] },
      f("nearbyFirmsDescription", "Nearby firms"), f("nearbyHazardous", "Hazardous installations nearby"), f("fmpOrIcs", "FMP or ICS"),
      f("firmEstablishmentYear", "Establishment year"), f("firmOwnership", "Ownership"), f("landAreaDecimals", "Land area (decimals)"),
      f("soilType", "Soil type"), f("productionType", "Production type"), f("cropsProduced", "Crops produced"), f("numberOfTreesOrGardens", "Number of trees / gardens"),
      f("firmLayout", "Firm layout", "image"),
    ],
  },
  {
    title: "Soil Testing",
    fields: [testGroup("soilNutrients", "Soil nutrients"), testGroup("phTest", "pH test"), testGroup("soilSalinity", "Soil salinity")],
    extra: "soilMore",
  },
  {
    title: "Plantation & Sowing",
    fields: [
      f("purchasedSeedQty", "Purchased seed quantity"), f("sellerName", "Seller name"), f("sellerAddress", "Seller address"), f("purchaseDate", "Purchase date"),
      f("price", "Price"), f("varietyName", "Variety"), f("germinationRate", "Germination rate"), f("purityRate", "Purity rate"), f("healthyStatus", "Healthy"),
      f("sowerName", "Sower"), f("sowingDate", "Sowing date"), f("sowingDistance", "Sowing distance"), f("seedNeededPerDecimal", "Seed needed per decimal"), f("suggestorName", "Suggested by"),
    ],
  },
];

const isEmpty = (value) => !hasFormContent(value);
const text = (value) => (Array.isArray(value) ? value.filter(Boolean).join(", ") : String(value));

function Rows({ field, value }) {
  const { t } = useLang();
  const rows = (Array.isArray(value) ? value : []).filter((row) => row && typeof row === "object" && hasFormContent(row));
  if (!rows.length) return null;
  const cols = field.cols.filter((col) => rows.some((row) => !isEmpty(row[col.k])));
  return (
    <div className="sc-field sc-wide">
      <div className="sc-label">{t(field.l)}</div>
      <div className="sc-tablewrap">
        <table>
          <thead><tr>{cols.map((col) => <th key={col.k}>{t(col.l)}</th>)}</tr></thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>{cols.map((col) => <td key={col.k}>{isEmpty(row[col.k]) ? "" : t(text(row[col.k]))}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Fields({ fields, data }) {
  const { t } = useLang();
  const source = data && typeof data === "object" ? data : {};
  return fields.map((field, i) => {
    if (field.t === "heading") return <h4 key={`h${i}`} className="sc-subhead">{t(field.l)}</h4>;
    const value = source[field.k];
    if (isEmpty(value)) return null;
    if (field.t === "rows") return <Rows key={field.k} field={field} value={value} />;
    if (field.t === "group") {
      return (
        <div key={field.k} className="sc-group sc-wide">
          <div className="sc-label">{t(field.l)}</div>
          <div className="sc-grid"><Fields fields={field.fields} data={value} /></div>
        </div>
      );
    }
    if (field.t === "image") {
      return (
        <div key={field.k} className="sc-field sc-wide">
          <div className="sc-label">{t(field.l)}</div>
          <a href={String(value)} target="_blank" rel="noopener noreferrer"><img className="sc-image" src={String(value)} alt={t(field.l)} /></a>
        </div>
      );
    }
    return (
      <div key={field.k} className="sc-field">
        <div className="sc-label">{t(field.l)}</div>
        <div className="sc-value">{t(text(value))}</div>
      </div>
    );
  });
}

function Card({ number, title, children, hasData }) {
  const { t, num } = useLang();
  return (
    <details className="sc-section" open={hasData}>
      <summary><span className="sc-num">{num(number)}</span>{title}{!hasData && <em> — {t("no records")}</em>}</summary>
      <div className="sc-grid">{children}</div>
    </details>
  );
}

export default function Scan() {
  const { code } = useParams();
  const { t, num, date: formatDate, lang } = useLang();
  const [response, setResponse] = useState({ code: null, data: null, error: "" });
  const [slowCode, setSlowCode] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const slowTimer = window.setTimeout(() => {
      if (!cancelled) setSlowCode(code);
    }, 30000);

    // Keep the request open through Render cold starts; zero disables Axios' timeout.
    axios
      .get(`${API_BASE}/public/shipments/${encodeURIComponent(code)}`, { timeout: 0 })
      .then((res) => {
        window.clearTimeout(slowTimer);
        if (!cancelled) setResponse({ code, data: res.data, error: "" });
      })
      .catch((err) => {
        window.clearTimeout(slowTimer);
        if (cancelled) return;
        let message = "Unable to load this label. The server may be waking up — please try again in a moment.";
        if (err.response?.status === 404) message = "This label was not found. Check the code printed on the package.";
        else if (err.response?.status === 429) message = "Too many requests. Please wait a minute and try again.";
        setResponse({ code, data: null, error: message });
      });
    return () => {
      cancelled = true;
      window.clearTimeout(slowTimer);
    };
  }, [code]);

  const data = response.code === code ? response.data : null;
  const error = response.code === code ? response.error : "";
  const isSlow = slowCode === code;
  const plot = data?.plot || {};
  const safety = data?.safety;
  let safetyNote = "";
  if (safety?.status === "ok") safetyNote = t("Spray-to-harvest gap recorded: {n} days (general minimum {min} days).", { n: safety.shortestDays, min: safety.minimumDays });
  else if (safety?.status === "warning") safetyNote = safety.shortestDays === null || safety.declaredFollowed === "No"
    ? t("Warning: the farmer reports the pre-harvest interval was not followed.")
    : t("Warning: only {n} days between the last spray and harvest (general minimum {min} days).", { n: safety.shortestDays, min: safety.minimumDays });
  else if (safety?.status === "no_spray_recorded") safetyNote = t("No spray record for this crop on this plot.");
  else if (safety?.status === "unknown") safetyNote = t("Spray records exist but the days before harvest are not recorded.");
  const sections = [];
  firstCards.forEach((card, i) => {
    const hasData = card.fields.some((x) => x.k && !isEmpty(plot[x.k])) || (card.extra && !isEmpty(plot[card.extra]));
    sections.push(
      <Card key={card.title} number={i + 1} title={t(card.title)} hasData={hasData}>
        <Fields fields={card.fields.filter((x) => !soilMoreFields.includes(x))} data={plot} />
        {card.extra && <Fields fields={soilMoreFields} data={plot[card.extra]} />}
      </Card>,
    );
  });
  extraCards.forEach((card, i) => {
    const value = plot[card.key];
    const hasData = !isEmpty(value);
    sections.push(
      <Card key={card.key} number={i + 4} title={lang === "bn" && card.bn ? card.bn : card.title} hasData={hasData}>
        {card.years
          ? ["y1", "y2"].map((yearKey, n) =>
              isEmpty(value?.[yearKey]) ? null : (
                <div key={yearKey} className="sc-group sc-wide">
                  <div className="sc-label">{t("Year {n}", { n: n + 1 })}</div>
                  <div className="sc-grid"><Fields fields={card.fields} data={value[yearKey]} /></div>
                </div>
              ),
            )
          : <Fields fields={card.fields} data={value} />}
      </Card>,
    );
  });

  return (
    <div className="sc-page">
      <div className="sc-card">
        <div className="sc-stripe" />
        <header className="sc-header">
          <div className="sc-brand">PARTNER</div>
          <h1>{t("Product information")}</h1>
        </header>

        {!data && !error && (
          <div className="sc-loading" role="status" aria-live="polite">
            <span className="sc-spinner" aria-hidden="true" />
            <div>
              <strong>{t("Gathering your farm records")}</strong>
              <p>
                {isSlow
                  ? t("The server is taking longer than usual to respond. Please keep this page open; we’re still waiting for your records.")
                  : t("We’re connecting to the traceability service. If the server is waking up, this may take around 30 seconds. Please keep this page open.")}
              </p>
            </div>
          </div>
        )}
        {error && <p className="sc-error" role="alert">{t(error)}</p>}

        {data && data.status === "cancelled" && (
          <div className="sc-void sc-void--cancelled" role="alert">
            <strong>{t("This label has been cancelled and is not valid.")}</strong>
            {data.statusReason && <p>{t("Reason")}: {data.statusReason}</p>}
            {data.statusAt && <p>{formatDate(data.statusAt)}</p>}
          </div>
        )}

        {data && data.status !== "cancelled" && (
          <>
            {data.status === "recalled" && (
              <div className="sc-void sc-void--recalled" role="alert">
                <strong>{t("RECALLED — do not sell or consume this product.")}</strong>
                {data.statusReason && <p>{t("Reason")}: {data.statusReason}</p>}
                {data.statusAt && <p>{formatDate(data.statusAt)}</p>}
              </div>
            )}
            {safetyNote && <div className={`sc-safety sc-safety--${data.safety.status}`}>{safetyNote}</div>}
            <section className="sc-summary">
              <div className="sc-crop">{data.crop}</div>
              <div className="sc-grid sc-summary-grid">
                <div className="sc-field"><div className="sc-label">{t("Quantity")}</div><div className="sc-value">{num(data.quantityKg)} {t("kg")}</div></div>
                <div className="sc-field"><div className="sc-label">{t("Harvest date")}</div><div className="sc-value">{formatDate(data.harvestDate)}</div></div>
                <div className="sc-field"><div className="sc-label">{t("Plot")}</div><div className="sc-value">{data.plotNumber ? t("Plot {n}", { n: data.plotNumber }) : "—"}</div></div>
                <div className="sc-field"><div className="sc-label">{t("Label code")}</div><div className="sc-value sc-mono">{data.code}</div></div>
                <div className="sc-field"><div className="sc-label">{t("Label created")}</div><div className="sc-value">{formatDate(data.createdAt)}</div></div>
              </div>
            </section>

            <section className="sc-summary">
              <div className="sc-sectiontitle">{t("Producer")}</div>
              <div className={`sc-producer-details${data.producer?.farmerPhoto ? " has-photo" : ""}`}>
                {data.producer?.farmerPhoto && (
                  <img
                    className="sc-farmer-photo"
                    src={data.producer.farmerPhoto}
                    alt={t("Farmer photo")}
                  />
                )}
                <div className="sc-grid">
                  <div className="sc-field"><div className="sc-label">{t("Name")}</div><div className="sc-value">{data.producer?.name}</div></div>
                  {data.producer?.farmerId && <div className="sc-field"><div className="sc-label">{t("Farmer ID")}</div><div className="sc-value">{data.producer.farmerId}</div></div>}
                  <div className="sc-field"><div className="sc-label">{t("Group")}</div><div className="sc-value">{data.producer?.groupName}</div></div>
                  <div className="sc-field"><div className="sc-label">{t("Address")}</div><div className="sc-value">{data.producer?.address}</div></div>
                  <div className="sc-field"><div className="sc-label">{t("Mobile")}</div><div className="sc-value">{data.producer?.mobile}</div></div>
                </div>
              </div>
            </section>

            <div className="sc-sectiontitle sc-pad">{t("Plot records (as on the label date)")}</div>
            <div className="sc-sections">{sections}</div>
          </>
        )}
      </div>
    </div>
  );
}
