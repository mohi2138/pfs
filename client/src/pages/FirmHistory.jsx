import { useState } from "react";
import api from "../api.js";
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
  "purchasedSeedQty", "sellerName", "sellerAddress", "price", "varietyName",
  "germinationRate", "purityRate", "healthyStatus", "sowerName", "sowingDate",
  "sowingDistance", "seedNeededPerDecimal", "suggestorName",
];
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

const steps = [
  "Firm History & Management",
  "Soil Testing Info",
  "Plantation & Sowing Equipment",
];

export default function FirmRecordWizard({ initialStep = 0, initialFirm = null, onSaved }) {
  const [step, setStep] = useState(initialStep);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [uploadedUrl, setUploadedUrl] = useState(initialFirm?.firmLayout || "");
  const [firm, setFirm] = useState(() => createFirmValues(initialFirm || {}));
  const [file, setFile] = useState(null);
  const [soil, setSoil] = useState(() => createSoilValues(initialFirm || {}));
  const [plant, setPlant] = useState(() => createPlantValues(initialFirm || {}));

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

  const handleSubmit = async (e) => {
    e.preventDefault();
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
      if (file) fd.append("firmLayout", file);
      const res = initialFirm
        ? await api.put(`/firms/${initialFirm._id}`, fd)
        : await api.post("/firms", fd);
      if (res.data?.firmLayout) setUploadedUrl(res.data.firmLayout);
      if (onSaved) {
        onSaved(res.data, Boolean(initialFirm));
      } else {
        setMessage(initialFirm ? "Firm record updated successfully." : "All data submitted successfully!");
      }
    } catch (err) {
      setMessage(err.response?.data?.message || "Failed to save");
    } finally {
      setLoading(false);
    }
  };

  const field = (name, label, value, onChange, type = "text", required = true, opts = null) => (
    <div className="fh-field">
      <label>{label}</label>
      {opts ? (
        <select name={name} value={value} onChange={onChange} required={required}>
          {opts.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : (
        <input name={name} type={type} value={value} onChange={onChange} required={required} />
      )}
    </div>
  );

  const soilSection = (key, title) => (
    <div className="fh-fieldset" style={{ marginBottom: "1rem" }}>
      <legend>{title}</legend>
      <div className="fh-field">
        <label>Status</label>
        <select value={soil[key].status} onChange={(e) => handleSoilChange(key, "status", e.target.value)}>
          <option value="Yes">Yes</option>
          <option value="No">No</option>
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
      <h2>{initialFirm ? "Edit firm record" : "New firm record"}</h2>
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
        {steps.map((s, i) => (
          <span key={i} style={{ padding: "0.3rem 0.7rem", borderRadius: "12px", background: i === step ? "#1f2a6b" : "#e6dcc3", color: i === step ? "#fff" : "#1f2a6b", fontSize: "0.75rem", fontWeight: 600 }}>
            {i + 1}. {s}
          </span>
        ))}
      </div>

      <form onSubmit={step === steps.length - 1 ? handleSubmit : (e) => { e.preventDefault(); next(); }} className="fh-form">
        {step === 0 && (
          <>
<div className="fh-field">
  <label>Firm Layout (image/pdf)</label>
  <input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files[0])} />
  {file && <small style={{ color: "#008a40" }}>Selected: {file.name}</small>}
  {uploadedUrl && (
    <small style={{ color: "#1f2a6b" }}>
      Uploaded: <a href={uploadedUrl} target="_blank" rel="noreferrer">View file</a>
    </small>
  )}
</div>
            {field("firmLineNumber", "Firm Line Number", firm.firmLineNumber, handleFirmChange)}
            {field("firmMouza", "Firm Mouza", firm.firmMouza, handleFirmChange)}
            <fieldset className="fh-fieldset">
              <legend>Firm Boundary</legend>
              <div className="fh-grid">
                {["east", "west", "north", "south"].map((d) => (
                  <div className="fh-field" key={d}>
                    <label>{d.charAt(0).toUpperCase() + d.slice(1)}</label>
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
          </>
        )}

        {step === 2 && (
          <>
            {field("purchasedSeedQty", "Purchased seed/plants quantity", plant.purchasedSeedQty, handlePlantChange)}
            {field("sellerName", "Seller's name", plant.sellerName, handlePlantChange)}
            {field("sellerAddress", "Seller's address", plant.sellerAddress, handlePlantChange)}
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

        <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem" }}>
          {step > 0 && <button type="button" onClick={prev}>Back</button>}
          {step < steps.length - 1 && <button type="submit">Next</button>}
          {step === steps.length - 1 && <button type="submit" disabled={loading}>{loading ? "Saving..." : initialFirm ? "Save changes" : "Submit All"}</button>}
        </div>
        {message && <p className="fh-message">{message}</p>}
      </form>
    </div>
  );
}
