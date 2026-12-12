import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api.js";
import "./Signup.css";

const emptyAddress = { village: "", postOffice: "", upzilla: "", district: "" };

function Field({
  name,
  label,
  value,
  onChange,
  type = "text",
  required = true,
  toggle,
}) {
  return (
    <div className={`signup-field${toggle ? " has-toggle" : ""}`}>
      <input
        id={name}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder=" "
        required={required}
      />
      <label htmlFor={name}>
        {label}
        {required && <span className="req">*</span>}
      </label>
      {toggle}
    </div>
  );
}

export default function Signup() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [sameAddress, setSameAddress] = useState(false);
  const [form, setForm] = useState({
    name: "",
    groupName: "",
    fatherName: "",
    motherName: "",
    mobile: "",
    email: "",
    website: "",
    password: "",
    permanentAddress: { ...emptyAddress },
    presentAddress: { ...emptyAddress },
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name.startsWith("perm_")) {
      const key = name.replace("perm_", "");
      setForm((f) => {
        const permanentAddress = { ...f.permanentAddress, [key]: value };
        return {
          ...f,
          permanentAddress,
          presentAddress: sameAddress
            ? { ...permanentAddress }
            : f.presentAddress,
        };
      });
    } else if (name.startsWith("present_")) {
      const key = name.replace("present_", "");
      setForm((f) => ({
        ...f,
        presentAddress: { ...f.presentAddress, [key]: value },
      }));
    } else {
      setForm((f) => ({ ...f, [name]: value }));
    }
  };

  const handleSameAddress = (e) => {
    const checked = e.target.checked;
    setSameAddress(checked);
    if (checked) {
      setForm((f) => ({ ...f, presentAddress: { ...f.permanentAddress } }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/users", form);
      alert("Registration successful! Please login.");
      navigate("/login");
    } catch (err) {
      alert(err.response?.data?.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const addressFields = (prefix, data, disabled = false) => (
    <div className="signup-grid">
      {[
        ["village", "Village"],
        ["postOffice", "Post Office"],
        ["upzilla", "Upzilla"],
        ["district", "District"],
      ].map(([key, label]) => (
        <div
          key={key}
          style={disabled ? { opacity: 0.6, pointerEvents: "none" } : undefined}
        >
          <Field
            name={`${prefix}_${key}`}
            label={label}
            value={data[key]}
            onChange={handleChange}
          />
        </div>
      ))}
    </div>
  );

  return (
    <div className="signup-page">
      <div className="signup-card">
        {/* Header */}
        <header className="signup-header">
          <img
            className="signup-logo"
            src="/logos/c.png"
            alt="Government of Bangladesh"
          />
          <div>
            <h1 className="signup-title">
              Program on Agricultural and Rural Transformation for Nutrition,
              Entrepreneurship, and Resilience in Bangladesh
            </h1>
            <div className="signup-partner">PARTNER</div>
          </div>
          <img
            className="signup-logo"
            src="/logos/b.png"
            alt="Department of Agricultural Extension"
          />
        </header>

        <div className="signup-banner">Create Account</div>
        <p className="signup-subtitle">
          Developing Policy / Regulatory Framework, Strategic Action Plan,
          Protocol etc. for GAP Certification
        </p>

        <form onSubmit={handleSubmit}>
          {/* Personal info */}
          <section className="signup-section">
            <span className="signup-section-title">Personal Information</span>
            <div className="signup-grid">
              <Field
                name="name"
                label="Full Name"
                value={form.name}
                onChange={handleChange}
              />
              <Field
                name="groupName"
                label="Group Name"
                value={form.groupName}
                onChange={handleChange}
              />
              <Field
                name="fatherName"
                label="Father's Name"
                value={form.fatherName}
                onChange={handleChange}
              />
              <Field
                name="motherName"
                label="Mother's Name"
                value={form.motherName}
                onChange={handleChange}
              />
            </div>
          </section>

          {/* Contact & account */}
          <section className="signup-section">
            <span className="signup-section-title">Contact &amp; Account</span>
            <div className="signup-grid">
              <Field
                name="mobile"
                label="Mobile"
                type="tel"
                value={form.mobile}
                onChange={handleChange}
              />
              <Field
                name="email"
                label="Email"
                type="email"
                value={form.email}
                onChange={handleChange}
              />
              <Field
                name="website"
                label="Website (optional)"
                value={form.website}
                onChange={handleChange}
                required={false}
              />
              <Field
                name="password"
                label="Password"
                type={showPass ? "text" : "password"}
                value={form.password}
                onChange={handleChange}
                toggle={
                  <button
                    type="button"
                    className="signup-toggle"
                    onClick={() => setShowPass((s) => !s)}
                  >
                    {showPass ? "Hide" : "Show"}
                  </button>
                }
              />
            </div>
          </section>

          {/* Addresses */}
          <div className="signup-address-row">
            <section className="signup-section">
              <span className="signup-section-title">Permanent Address</span>
              {addressFields("perm", form.permanentAddress)}
            </section>
            <section className="signup-section">
              <span className="signup-section-title">Present Address</span>
              {addressFields("present", form.presentAddress, sameAddress)}
            </section>
          </div>

          <label className="signup-check">
            <input
              type="checkbox"
              checked={sameAddress}
              onChange={handleSameAddress}
            />
            Present address is the same as permanent address
          </label>

          <button type="submit" className="signup-btn" disabled={loading}>
            {loading ? "Registering..." : "Register"}
          </button>

          <p className="signup-switch">
            Already have an account? <Link to="/login">Login here</Link>
          </p>
        </form>

        {/* Footer */}
        <footer className="signup-footer">
          <div className="signup-footer-item">
            <img src="/logos/a.png" alt="ARMS" className="signup-footer-logo" />
            <div className="signup-footer-text">
              <strong>AR MALIK SEEDS PVT. LTD.</strong>
            </div>
          </div>
          <div className="signup-footer-item">
            <img
              src="/logos/d.png"
              alt="Matrix"
              className="signup-footer-logo signup-footer-logo--matrix"
            />
            <div className="signup-footer-text">
              <strong>MATRIX BUSINESS DEVELOPMENT LTD</strong>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
