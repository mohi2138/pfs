import { useEffect, useRef, useState } from "react";
import api from "../api.js";
import { useLang } from "../LanguageContext.js";
import {
  cleanFormValue,
  extraCards,
  hasCompleteRows,
  hasFormContent,
  mergeExtraWithDefaults,
  soilMoreFields,
} from "./firmHistoryCards.js";
import "./FirmHistory.css";

const emptyBoundary = { east: "", west: "", north: "", south: "" };
const emptySoil = { status: "No", testDate: "", testedBy: "", testingFee: "", otherMeasures: "" };
const emptyFirm = {
  firmLineNumber: "", firmMouza: "", firmBoundary: { ...emptyBoundary },
  union: "", upzilla: "", district: "", nearbyFirmsDescription: "",
  nearbyHazardous: "No", fmpOrIcs: "No", firmEstablishmentYear: "",
  firmOwnership: "Self", landAreaDecimals: "", soilType: "Bele",
  productionType: "One crop", cropsProduced: "", numberOfTreesOrGardens: "",
};
const firmFields = Object.keys(emptyFirm).filter((key) => key !== "firmBoundary");
const plantFields = [
  "purchasedSeedQty", "sellerName", "sellerAddress", "purchaseDate", "price", "varietyName",
  "germinationRate", "purityRate", "healthyStatus", "sowerName", "sowingDate",
  "sowingDistance", "seedNeededPerDecimal", "suggestorName",
];
const extraSectionKeys = ["soilMore", ...extraCards.map(({ key }) => key)];
const createFirmValues = (source = {}) => ({
  ...Object.fromEntries(firmFields.map((key) => [key, source[key] ?? emptyFirm[key]])),
  firmBoundary: { ...emptyBoundary, ...source.firmBoundary },
});
const createSoilValues = (source = {}) => ({
  soilNutrients: { ...emptySoil, ...source.soilNutrients },
  phTest: { ...emptySoil, ...source.phTest },
  soilSalinity: { ...emptySoil, ...source.soilSalinity },
});
const createPlantValues = (source = {}) => Object.fromEntries(
  plantFields.map((key) => [key, source[key] ?? (key === "healthyStatus" ? "Yes" : "")]),
);
const createExtraValues = (firm = {}, draftExtra = {}) => {
  const source = {};
  extraSectionKeys.forEach((key) => {
    if (draftExtra[key] !== undefined) source[key] = draftExtra[key];
    else if (firm[key] !== undefined) source[key] = firm[key];
  });
  return mergeExtraWithDefaults(source);
};

const steps = [
  "Firm History & Management",
  "Soil Testing Info",
  "Plantation & Sowing Equipment",
  ...extraCards.map((card) => card.title),
];
const FIXED_STEPS = 3;
const fieldSections = new Map([
  ...firmFields.map((key) => [key, 0]),
  ["firmBoundary", 0],
  ["soilNutrients", 1],
  ["phTest", 1],
  ["soilSalinity", 1],
  ["soilMore", 1],
  ...plantFields.map((key) => [key, 2]),
  ...extraCards.map((card, index) => [card.key, FIXED_STEPS + index]),
]);

const fieldLabel = (key) => {
  const knownLabels = {
    firmBoundary: "Firm Boundary",
    soilNutrients: "Soil Nutrients Test",
    phTest: "pH Test",
    soilSalinity: "Soil Salinity Test",
    soilMore: "Soil risk details",
  };
  return knownLabels[key]
    || extraCards.find((card) => card.key === key)?.title
    || key.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
};

const findSubmitErrorStep = (data) => {
  const errors = Array.isArray(data.fieldErrors) ? data.fieldErrors : [];
  const fields = [data.field, ...errors.map((error) => error.field)].filter(Boolean);
  for (const field of fields) {
    const section = fieldSections.get(String(field).split(".")[0]);
    if (section !== undefined) return section;
  }

  const cardKey = Array.isArray(data.cardKeys) ? data.cardKeys[0] : null;
  if (cardKey) {
    const section = fieldSections.get(cardKey);
    if (section !== undefined) return section;
  }

  const message = String(data.message || "");
  const matchingCard = extraCards.find((card) => message.includes(card.title));
  if (matchingCard) return fieldSections.get(matchingCard.key);
  const matchingStep = steps.findIndex((title) => message.includes(title));
  if (matchingStep >= 0) return matchingStep;

  const matchingField = [...fieldSections.keys()]
    .sort((left, right) => right.length - left.length)
    .find((key) => message.includes(key));
  return matchingField ? fieldSections.get(matchingField) : null;
};

const getSubmitFeedback = (error, t) => {
  const data = error.response?.data || {};
  const message = String(data.message || "");
  const status = error.response?.status;
  const step = findSubmitErrorStep(data);
  const sectionName = step === null ? "" : steps[step];
  const sectionShown = t(sectionName);
  const cardLabel = step === null ? "" : t("Card {n} ({name})", { n: step + 1, name: t(sectionName) });
  const fieldError = Array.isArray(data.fieldErrors) ? data.fieldErrors[0] : null;
  const field = data.field || fieldError?.field;
  const rootField = field ? String(field).split(".")[0] : "";
  const label = t(rootField ? fieldLabel(rootField) : sectionName);

  if (status === 401) {
    return { step: null, message: t("Your session has expired. Sign in again before submitting.") };
  }
  if (status === 413) {
    return { step: null, message: t("The selected file is too large. Choose a file smaller than 5 MB.") };
  }
  if (/Complete every started table row/i.test(message) && sectionName) {
    return {
      step,
      message: t("A row in {section} is partly filled. Complete every cell in that row, or remove the row, then submit again.", { section: sectionShown }),
    };
  }
  if (/Complete at least one field in each required card/i.test(message) && sectionName) {
    return { step, message: t("Add at least one detail to {section}, then submit again.", { section: sectionShown }) };
  }
  if (/Invalid .* data|data must be an object/i.test(message) && step !== null) {
    return {
      step,
      message: t("The {label} details could not be read. Review {card} and enter those values again.", { label, card: cardLabel }),
    };
  }
  if (fieldError && step !== null) {
    const isRequired = /required/i.test(fieldError.message || "");
    return {
      step,
      message: isRequired
        ? t("Please fill in {label} on {card}.", { label, card: cardLabel })
        : t("The value for {label} on {card} is invalid. Check its format or choose an available option.", { label, card: cardLabel }),
    };
  }
  if (status === 404) {
    return { step: null, message: t("This firm record could not be found. Return to the firm list and open it again.") };
  }
  if (status >= 500) {
    return {
      step: null,
      message: `${t("The server could not save this record. Your draft is still saved in this browser. Please try again later.")}${data.requestId ? ` ${t("Reference")}: ${data.requestId}` : ""}`,
    };
  }
  if (status === 400 && sectionName) {
    return {
      step,
      message: t("Some information in {section} is missing or invalid. Review {card} and try again.", { section: sectionShown, card: cardLabel }),
    };
  }
  return {
    step: null,
    message: `${t("We could not save the firm record. Your draft is still saved in this browser. Check your connection and try again.")}${data.requestId ? ` ${t("Reference")}: ${data.requestId}` : ""}`,
  };
};

const mergeObject = (base, source) => ({
  ...base,
  ...source,
});

const getDraftKey = (userId, firmId) =>
  `pfs_firm_draft:v1:${encodeURIComponent(userId || "unknown-user")}:${firmId || "new"}`;

const readDraft = (key, userId, firmId) => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { value: null, warning: "" };
    const value = JSON.parse(raw);
    if (
      value.version !== 1 ||
      value.userId !== (userId || "unknown-user") ||
      value.firmId !== (firmId || null)
    ) {
      return { value: null, warning: "An outdated draft was ignored." };
    }
    return { value, warning: "" };
  } catch {
    return { value: null, warning: "The saved draft could not be read." };
  }
};

const tokenUserId = () => {
  const token = localStorage.getItem("token") || "";
  const encodedPayload = token.split(".")[1] || "";
  try {
    const base64Payload = encodedPayload.replace(/-/g, "+").replace(/_/g, "/");
    const paddedPayload = base64Payload.padEnd(Math.ceil(base64Payload.length / 4) * 4, "=");
    const payload = JSON.parse(atob(paddedPayload));
    return payload.id || encodedPayload || token;
  } catch {
    return encodedPayload || token;
  }
};

export default function FirmRecordWizard({
  initialStep = 0,
  initialFirm = null,
  onSaved,
  onClose,
  userId = tokenUserId(),
}) {
  const { t, lang } = useLang();
  const stepTitle = (title) => {
    const card = extraCards.find((item) => item.title === title);
    return lang === "bn" && card?.bn ? card.bn : t(title);
  };
  const firmId = initialFirm?._id || null;
  const draftKey = getDraftKey(userId, firmId);
  const [storedDraft] = useState(() => readDraft(draftKey, userId, firmId));
  const [step, setStep] = useState(initialStep);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const formRef = useRef(null);
  const messageRef = useRef(null);
  const [uploadedUrl, setUploadedUrl] = useState(initialFirm?.firmLayout || "");
  const draftValues = storedDraft.value;
  const [draftWarning, setDraftWarning] = useState(storedDraft.warning);
  const [firm, setFirm] = useState(() =>
    createFirmValues(mergeObject(initialFirm || {}, draftValues?.firm || {})),
  );
  const [file, setFile] = useState(null);
  const [soil, setSoil] = useState(() =>
    createSoilValues(mergeObject(initialFirm || {}, draftValues?.soil || {})),
  );
  const [plant, setPlant] = useState(() =>
    createPlantValues(mergeObject(initialFirm || {}, draftValues?.plant || {})),
  );
  const [extra, setExtra] = useState(() =>
    createExtraValues(initialFirm || {}, draftValues?.extra || {}),
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          version: 1,
          userId: userId || "unknown-user",
          firmId,
          firm,
          soil,
          plant,
          extra,
        }),
      );
    } catch (error) {
      console.error("Firm draft could not be saved:", error);
    }
  }, [draftKey, extra, firm, firmId, plant, soil, userId]);

  useEffect(() => {
    if (message) messageRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [message]);

  const setExtraSection = (key, value) =>
    setExtra((current) => ({ ...current, [key]: value }));

  const handleFirmChange = (e) => {
    const { name, value } = e.target;
    if (name.startsWith("boundary_")) {
      const key = name.replace("boundary_", "");
      setFirm((f) => ({ ...f, firmBoundary: { ...f.firmBoundary, [key]: value } }));
    } else {
      setFirm((f) => ({ ...f, [name]: value }));
    }
  };

  const handleSoilChange = (section, field, value) => {
    setSoil((s) => ({ ...s, [section]: { ...s[section], [field]: value } }));
  };

  const handlePlantChange = (e) => {
    const { name, value } = e.target;
    setPlant((p) => ({ ...p, [name]: value }));
  };

  const next = () => setStep((s) => Math.min(s + 1, steps.length - 1));
  const prev = () => setStep((s) => Math.max(s - 1, 0));
  const nextAfterValidation = () => {
    if (formRef.current?.reportValidity()) next();
  };
  const selectStep = (nextStep) => {
    setMessage("");
    setStep(nextStep);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const incompleteCard = extraCards.find(
      (card) => !hasCompleteRows(cleanFormValue(extra[card.key])),
    );
    if (incompleteCard) {
      setStep(steps.indexOf(incompleteCard.title));
      setMessage(t("Complete each started table row in \"{card}\" before submitting.", { card: stepTitle(incompleteCard.title) }));
      return;
    }
    const missingCard = extraCards.find(
      (card) => !hasFormContent(cleanFormValue(extra[card.key])),
    );
    if (missingCard) {
      setStep(steps.indexOf(missingCard.title));
      setMessage(t("Complete at least one field in \"{card}\" before submitting.", { card: stepTitle(missingCard.title) }));
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const fd = new FormData();
      Object.entries(firm).forEach(([k, v]) => {
        if (k === "firmBoundary") fd.append(k, JSON.stringify(v));
        else fd.append(k, v);
      });
      fd.append("soilNutrients", JSON.stringify(soil.soilNutrients));
      fd.append("phTest", JSON.stringify(soil.phTest));
      fd.append("soilSalinity", JSON.stringify(soil.soilSalinity));
      Object.entries(plant).forEach(([k, v]) => fd.append(k, v));
      extraSectionKeys.forEach((key) =>
        fd.append(key, JSON.stringify(cleanFormValue(extra[key]))),
      );
      if (file) fd.append("firmLayout", file);
      const res = initialFirm
        ? await api.put(`/firms/${initialFirm._id}`, fd)
        : await api.post("/firms", fd);
      if (res.data?.firmLayout) setUploadedUrl(res.data.firmLayout);
      try {
        localStorage.removeItem(draftKey);
      } catch {
        setDraftWarning(t("The saved draft could not be cleared from this browser."));
      }
      if (onSaved) {
        onSaved(res.data, Boolean(initialFirm));
      } else {
        setMessage(t(initialFirm ? "Firm record updated successfully." : "All data submitted successfully!"));
      }
    } catch (err) {
      const feedback = getSubmitFeedback(err, t);
      if (feedback.step !== null) setStep(feedback.step);
      setMessage(feedback.message);
    } finally {
      setLoading(false);
    }
  };

  const field = (name, label, value, onChange, type = "text", required = true, opts = null) => (
    <div className="fh-field">
      <label>{t(label)}</label>
      {opts ? (
        <select name={name} value={value} onChange={onChange} required={required}>
          {opts.map((o) => <option key={o} value={o}>{t(o)}</option>)}
        </select>
      ) : (
        <input name={name} type={type} value={value} onChange={onChange} required={required} />
      )}
    </div>
  );

  const dynamicCard = step >= FIXED_STEPS ? extraCards[step - FIXED_STEPS] : null;

  const soilSection = (key, title) => (
    <div className="fh-fieldset" style={{ marginBottom: "1rem" }}>
      <legend>{t(title)}</legend>
      <div className="fh-field">
        <label>{t("Status")}</label>
        <select value={soil[key].status} onChange={(e) => handleSoilChange(key, "status", e.target.value)}>
          <option value="Yes">{t("Yes")}</option>
          <option value="No">{t("No")}</option>
        </select>
      </div>
      {soil[key].status === "Yes" && (
        <>
          {field(`${key}_testDate`, "Test Date", soil[key].testDate, (e) => handleSoilChange(key, "testDate", e.target.value), "date")}
          {field(`${key}_testedBy`, "Tested by Institute", soil[key].testedBy, (e) => handleSoilChange(key, "testedBy", e.target.value))}
          {field(`${key}_testingFee`, "Testing Fee", soil[key].testingFee, (e) => handleSoilChange(key, "testingFee", e.target.value), "number")}
          {field(`${key}_otherMeasures`, "Other risk prevention measures", soil[key].otherMeasures, (e) => handleSoilChange(key, "otherMeasures", e.target.value), "text", false)}
        </>
      )}
    </div>
  );

  return (
    <div className="fh-page">
      <h2>{initialFirm ? (initialFirm.plotNumber ? t("Edit Plot {n}", { n: initialFirm.plotNumber }) : t("Edit firm record")) : t("New plot")}</h2>
      <div className="fh-progress" aria-label={t("Card {n} of {total}", { n: step + 1, total: steps.length })}>
        <div className="fh-progress-text">{t("Card {n} of {total}", { n: step + 1, total: steps.length })}</div>
        <div className="fh-progress-bar">
          <span style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
        </div>
      </div>
      {dynamicCard && lang !== "bn" && <p className="fh-bn">{dynamicCard.bn}</p>}
      {(message || draftWarning) && (
        <p
          ref={messageRef}
          id="firm-submit-message"
          className={`fh-message${message ? " fh-error" : ""}`}
          role={message ? "alert" : "status"}
          tabIndex={-1}
        >
          {message || draftWarning}
        </p>
      )}

      {initialFirm && (
        <nav className="fh-card-nav" aria-label={t("Choose a card to edit")}>
          <p>{t("Choose a card to edit. Save your changes from any card.")}</p>
          <div className="fh-card-nav-list">
            {steps.map((title, index) => (
              <button
                type="button"
                key={title}
                className={index === step ? "fh-card-nav-active" : ""}
                aria-current={index === step ? "step" : undefined}
                onClick={() => selectStep(index)}
              >
                <span>{t("Card {n}", { n: index + 1 })}</span>
                <strong>{stepTitle(title)}</strong>
              </button>
            ))}
          </div>
        </nav>
      )}

      <form
        ref={formRef}
        key={step}
        onSubmit={initialFirm
          ? handleSubmit
          : step === steps.length - 1
            ? handleSubmit
            : (e) => { e.preventDefault(); next(); }}
        className="fh-form fh-flip"
      >
        {step === 0 && (
          <>
<div className="fh-field">
  <label>{t("Firm Layout (image/pdf)")}</label>
  <input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files[0])} />
  {file && <small style={{ color: "#008a40" }}>{t("Selected")}: {file.name}</small>}
  {uploadedUrl && (
    <small style={{ color: "#1f2a6b" }}>
      {t("Uploaded")}: <a href={uploadedUrl} target="_blank" rel="noreferrer">{t("View file")}</a>
    </small>
  )}
</div>
            {field("firmLineNumber", "Firm Line Number", firm.firmLineNumber, handleFirmChange)}
            {field("firmMouza", "Firm Mouza", firm.firmMouza, handleFirmChange)}
            <fieldset className="fh-fieldset">
              <legend>{t("Firm Boundary")}</legend>
              <div className="fh-grid">
                {["east", "west", "north", "south"].map((d) => (
                  <div className="fh-field" key={d}>
                    <label>{t(d.charAt(0).toUpperCase() + d.slice(1))}</label>
                    <input name={`boundary_${d}`} value={firm.firmBoundary[d]} onChange={handleFirmChange} />
                  </div>
                ))}
              </div>
            </fieldset>
            {field("union", "Union", firm.union, handleFirmChange)}
            {field("upzilla", "Upzilla", firm.upzilla, handleFirmChange)}
            {field("district", "District", firm.district, handleFirmChange)}
            {field("nearbyFirmsDescription", "Nearby Firms Description", firm.nearbyFirmsDescription, handleFirmChange, "text", false)}
            {field("nearbyHazardous", "Hazardous installations nearby?", firm.nearbyHazardous, handleFirmChange, "text", true, ["Yes", "No"])}
            {field("fmpOrIcs", "FMP or ICS available?", firm.fmpOrIcs, handleFirmChange, "text", true, ["Yes", "No"])}
            {field("firmEstablishmentYear", "Firm Establishment Year", firm.firmEstablishmentYear, handleFirmChange, "number")}
            {field("firmOwnership", "Firm Ownership", firm.firmOwnership, handleFirmChange, "text", true, ["Self", "Lease", "Contract"])}
            {field("landAreaDecimals", "Land Area (Decimals)", firm.landAreaDecimals, handleFirmChange, "number")}
            {field("soilType", "Soil Type", firm.soilType, handleFirmChange, "text", true, ["Bele", "Do Ash", "Etel", "Bele Do Ash"])}
            {field("productionType", "Types of Production", firm.productionType, handleFirmChange, "text", true, ["One crop", "Two crops", "Three crops", "Four crops"])}
            {field("cropsProduced", "What crop is being produced?", firm.cropsProduced, handleFirmChange)}
            {field("numberOfTreesOrGardens", "Number of trees or gardens", firm.numberOfTreesOrGardens, handleFirmChange, "number")}
          </>
        )}

        {step === 1 && (
          <>
            {soilSection("soilNutrients", "Soil Nutrients Test")}
            {soilSection("phTest", "pH Test")}
            {soilSection("soilSalinity", "Soil Salinity Test")}
            <DynamicFields
              fields={soilMoreFields}
              value={extra.soilMore}
              onChange={(value) => setExtraSection("soilMore", value)}
            />
          </>
        )}

        {step === 2 && (
          <>
            {field("purchasedSeedQty", "Purchased seed/plants quantity", plant.purchasedSeedQty, handlePlantChange)}
            {field("sellerName", "Seller's name", plant.sellerName, handlePlantChange)}
            {field("sellerAddress", "Seller's address", plant.sellerAddress, handlePlantChange)}
            {field("purchaseDate", "Purchase date of seed/plants", plant.purchaseDate, handlePlantChange, "date", false)}
            {field("price", "Price", plant.price, handlePlantChange, "number")}
            {field("varietyName", "Variety name", plant.varietyName, handlePlantChange)}
            {field("germinationRate", "Germination rate", plant.germinationRate, handlePlantChange)}
            {field("purityRate", "Purity rate", plant.purityRate, handlePlantChange)}
            {field("healthyStatus", "Healthy status", plant.healthyStatus, handlePlantChange, "text", true, ["Yes", "No"])}
            {field("sowerName", "Sower's name", plant.sowerName, handlePlantChange)}
            {field("sowingDate", "Sowing date", plant.sowingDate, handlePlantChange, "date")}
            {field("sowingDistance", "Sowing distance", plant.sowingDistance, handlePlantChange)}
            {field("seedNeededPerDecimal", "Seed needed per decimal", plant.seedNeededPerDecimal, handlePlantChange)}
            {field("suggestorName", "Suggestor's name", plant.suggestorName, handlePlantChange)}
          </>
        )}

        {dynamicCard && !dynamicCard.years && (
          <DynamicFields
            fields={dynamicCard.fields}
            value={extra[dynamicCard.key]}
            onChange={(value) => setExtraSection(dynamicCard.key, value)}
          />
        )}

        {dynamicCard?.years &&
          ["y1", "y2"].map((year, index) => (
            <fieldset className="fh-fieldset" key={year}>
              <legend>{t("Year {n}", { n: index + 1 })}</legend>
              <DynamicFields
                fields={dynamicCard.fields}
                value={extra[dynamicCard.key][year]}
                onChange={(value) =>
                  setExtraSection(dynamicCard.key, {
                    ...extra[dynamicCard.key],
                    [year]: value,
                  })
                }
              />
            </fieldset>
          ))}

        <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem" }}>
          {step > 0 && <button type="button" onClick={prev}>{t("Back")}</button>}
          {step < steps.length - 1 && (
            <button
              type={initialFirm ? "button" : "submit"}
              onClick={initialFirm ? nextAfterValidation : undefined}
            >
              {t("Next")}
            </button>
          )}
          {initialFirm && (
            <button type="submit" disabled={loading}>
              {loading ? t("Saving...") : t("Save changes")}
            </button>
          )}
          {!initialFirm && step === steps.length - 1 && (
            <button type="submit" disabled={loading}>
              {loading ? t("Saving...") : t("Submit All")}
            </button>
          )}
          {onClose && <button type="button" onClick={onClose}>{t("Cancel")}</button>}
        </div>
      </form>
    </div>
  );
}

function Control({ definition, value, onChange }) {
  const { t } = useLang();
  if (definition.t === "textarea") {
    return <textarea rows={4} value={value || ""} onChange={(event) => onChange(event.target.value)} />;
  }
  if (definition.t === "select") {
    return (
      <select value={value || ""} onChange={(event) => onChange(event.target.value)}>
        <option value="">{t("Select…")}</option>
        {definition.opts.map((option) => <option key={option} value={option}>{t(option)}</option>)}
      </select>
    );
  }
  return (
    <input
      type={definition.t || "text"}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function RowsEditor({ definition, value, onChange }) {
  const { t, num } = useLang();
  const rows = Array.isArray(value) && value.length ? value : [Object.fromEntries(definition.cols.map((col) => [col.k, ""]))];
  const updateCell = (rowIndex, key, nextValue) =>
    onChange(rows.map((row, index) => index === rowIndex ? { ...row, [key]: nextValue } : row));
  const totals = (definition.sum || []).map((key) => [
    key,
    rows.reduce((sum, row) => sum + (Number.parseFloat(row[key]) || 0), 0),
  ]);
  return (
    <div className="fh-rows">
      <div className="fh-rows-title">{t(definition.l)}</div>
      {rows.map((row, rowIndex) => (
        <div className="fh-row" key={rowIndex}>
          <div className="fh-row-head">
            <span>#{num(rowIndex + 1)}</span>
            {rows.length > 1 && (
              <button
                type="button"
                className="fh-mini fh-mini-del"
                onClick={() => onChange(rows.filter((_, index) => index !== rowIndex))}
              >
                {t("Remove")}
              </button>
            )}
          </div>
          <div className="fh-grid">
            {definition.cols.map((col) => (
              <div className="fh-field" key={col.k}>
                <label>{t(col.l)}</label>
                <Control
                  definition={col}
                  value={row[col.k]}
                  onChange={(nextValue) => updateCell(rowIndex, col.k, nextValue)}
                />
              </div>
            ))}
          </div>
        </div>
      ))}
      <button
        type="button"
        className="fh-mini"
        onClick={() => onChange([...rows, Object.fromEntries(definition.cols.map((col) => [col.k, ""]))])}
      >
        + {t("Add row")}
      </button>
      {totals.length > 0 && (
        <div className="fh-total">
          {t("Total")}: {totals.map(([key, total]) => `${t(definition.cols.find((col) => col.k === key).l)} = ${num(total)}`).join(" | ")}
        </div>
      )}
    </div>
  );
}

function DynamicFields({ fields, value, onChange }) {
  const { t } = useLang();
  const setField = (key, nextValue) => onChange({ ...value, [key]: nextValue });
  return fields.map((definition, index) => {
    if (definition.t === "heading") {
      return <h4 className="fh-h" key={`heading-${index}`}>{t(definition.l)}</h4>;
    }
    if (definition.t === "rows") {
      return (
        <RowsEditor
          key={definition.k}
          definition={definition}
          value={value[definition.k]}
          onChange={(nextValue) => setField(definition.k, nextValue)}
        />
      );
    }
    if (definition.t === "multi") {
      const selected = Array.isArray(value[definition.k]) ? value[definition.k] : [];
      return (
        <fieldset className="fh-fieldset" key={definition.k}>
          <legend>{t(definition.l)}</legend>
          <div className="fh-checks">
            {definition.opts.map((option) => (
              <label className="fh-check" key={option}>
                <input
                  type="checkbox"
                  checked={selected.includes(option)}
                  onChange={(event) => setField(
                    definition.k,
                    event.target.checked
                      ? [...selected, option]
                      : selected.filter((item) => item !== option),
                  )}
                />
                <span>{t(option)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      );
    }
    return (
      <div className="fh-field" key={definition.k}>
        <label>{t(definition.l)}</label>
        <Control
          definition={definition}
          value={value[definition.k]}
          onChange={(nextValue) => setField(definition.k, nextValue)}
        />
      </div>
    );
  });
}
