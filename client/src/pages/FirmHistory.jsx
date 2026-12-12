import { useState } from "react";
import api from "../api.js";
import "./FirmHistory.css";

const emptyBoundary = { east: "", west: "", north: "", south: "" };

export default function FirmHistory() {
  const [form, setForm] = useState({
    firmLineNumber: "",
    firmMouza: "",
    firmBoundary: { ...emptyBoundary },
    union: "",
    upzilla: "",
    district: "",
    nearbyFirmsDescription: "",
    nearbyHazardous: "No",
    fmpOrIcs: "No",
    firmEstablishmentYear: "",
    firmOwnership: "Self",
    landAreaDecimals: "",
    soilType: "Bele",
    productionType: "One crop",
    cropsProduced: "",
    numberOfTreesOrGardens: "",
  });
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name.startsWith("boundary_")) {
      const key = name.replace("boundary_", "");
      setForm((f) => ({ ...f, firmBoundary: { ...f.firmBoundary, [key]: value } }));
    } else {
      setForm((f) => ({ ...f, [name]: value }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (k === "firmBoundary") fd.append(k, JSON.stringify(v));
        else fd.append(k, v);
      });
      if (file) fd.append("firmLayout", file);
      await api.post("/firms", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setMessage("Firm history saved successfully!");
    } catch (err) {
      setMessage(err.response?.data?.message || "Failed to save");
    } finally {
      setLoading(false);
    }
  };

  const field = (name, label, type = "text", required = true, opts = null) => (
    <div className="fh-field">
      <label>{label}</label>
      {opts ? (
        <select name={name} value={form[name]} onChange={handleChange} required={required}>
          {opts.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : (
        <input name={name} type={type} value={form[name]} onChange={handleChange} required={required} />
      )}
    </div>
  );

  return (
    <div className="fh-page">
      <h2>Firm History &amp; Management</h2>
      <form onSubmit={handleSubmit} className="fh-form">
        <div className="fh-field">
          <label>Firm Layout (image/pdf)</label>
          <input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files[0])} />
        </div>
        {field("firmLineNumber", "Firm Line Number")}
        {field("firmMouza", "Firm Mouza")}
        <fieldset className="fh-fieldset">
          <legend>Firm Boundary</legend>
          <div className="fh-grid">
            {["east", "west", "north", "south"].map((d) => (
              <div className="fh-field" key={d}>
                <label>{d.charAt(0).toUpperCase() + d.slice(1)}</label>
                <input name={`boundary_${d}`} value={form.firmBoundary[d]} onChange={handleChange} />
              </div>
            ))}
          </div>
        </fieldset>
        {field("union", "Union")}
        {field("upzilla", "Upzilla")}
        {field("district", "District")}
        {field("nearbyFirmsDescription", "Nearby Firms Description", "text", false)}
        {field("nearbyHazardous", "Hazardous installations nearby?", "text", true, ["Yes", "No"])}
        {field("fmpOrIcs", "FMP or ICS available?", "text", true, ["Yes", "No"])}
        {field("firmEstablishmentYear", "Firm Establishment Year", "number")}
        {field("firmOwnership", "Firm Ownership", "text", true, ["Self", "Lease", "Contract"])}
        {field("landAreaDecimals", "Land Area (Decimals)", "number")}
        {field("soilType", "Soil Type", "text", true, ["Bele", "Do Ash", "Etel", "Bele Do Ash"])}
        {field("productionType", "Types of Production", "text", true, ["One crop", "Two crops", "Three crops", "Four crops"])}
        {field("cropsProduced", "What crop is being produced?")}
        {field("numberOfTreesOrGardens", "Number of trees or gardens", "number")}

        <button type="submit" disabled={loading}>{loading ? "Saving..." : "Save Firm History"}</button>
        {message && <p className="fh-message">{message}</p>}
      </form>
    </div>
  );
}
