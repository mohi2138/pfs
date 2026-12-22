import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api.js";
import { useLang } from "../LanguageContext.js";
import "./Signup.css";

const emptyAddress = { village: "", postOffice: "", upzilla: "", district: "" };
const steps = ["Personal", "Contact & account", "Addresses"];

function Field({ name, label, value, onChange, type = "text", required = true, ...props }) {
  const { t } = useLang();
  return (
    <div className="signup-field">
      <input
        id={name}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder=" "
        required={required}
        {...props}
      />
      <label htmlFor={name}>
        {t(label)}
        {required && <span className="req">*</span>}
      </label>
    </div>
  );
}

export default function Signup() {
  const navigate = useNavigate();
  const { t, num } = useLang();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [sameAddress, setSameAddress] = useState(false);
  const [farmerPhoto, setFarmerPhoto] = useState(null);
  const [farmerPhotoPreview, setFarmerPhotoPreview] = useState("");
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const farmerPhotoPreviewRef = useRef("");
  const [form, setForm] = useState({
    name: "",
    farmerId: "",
    groupName: "",
    fatherName: "",
    motherName: "",
    mobile: "",
    email: "",
    website: "",
    password: "",
    confirmPassword: "",
    permanentAddress: { ...emptyAddress },
    presentAddress: { ...emptyAddress },
  });

  useEffect(() => () => {
    if (farmerPhotoPreviewRef.current) URL.revokeObjectURL(farmerPhotoPreviewRef.current);
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name.startsWith("perm_")) {
      const key = name.replace("perm_", "");
      setForm((current) => {
        const permanentAddress = { ...current.permanentAddress, [key]: value };
        return {
          ...current,
          permanentAddress,
          presentAddress: sameAddress ? { ...permanentAddress } : current.presentAddress,
        };
      });
    } else if (name.startsWith("present_")) {
      const key = name.replace("present_", "");
      setForm((current) => ({
        ...current,
        presentAddress: { ...current.presentAddress, [key]: value },
      }));
    } else {
      setForm((current) => ({ ...current, [name]: value }));
    }
  };

  const handleSameAddress = (e) => {
    const checked = e.target.checked;
    setSameAddress(checked);
    if (checked) {
      setForm((current) => ({ ...current, presentAddress: { ...current.permanentAddress } }));
    }
  };

  const handleFarmerPhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError(t("Choose a JPG, PNG, or WebP photo."));
      e.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError(t("Farmer photo must be 5 MB or smaller."));
      e.target.value = "";
      return;
    }
    if (farmerPhotoPreviewRef.current) URL.revokeObjectURL(farmerPhotoPreviewRef.current);
    const preview = URL.createObjectURL(file);
    farmerPhotoPreviewRef.current = preview;
    setFarmerPhoto(file);
    setFarmerPhotoPreview(preview);
    setError("");
  };

  const handleNext = (e) => {
    e.preventDefault();
    const formElement = e.currentTarget;
    if (!formElement.reportValidity()) return;
    if (step === 1 && form.password !== form.confirmPassword) {
      setError(t("Passwords do not match."));
      return;
    }
    setError("");
    setStep((current) => Math.min(current + 1, 3));
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError("");
    try {
      const payload = { ...form };
      delete payload.confirmPassword;
      if (farmerPhoto) {
        const formData = new FormData();
        Object.entries(payload).forEach(([key, value]) => {
          formData.append(key, typeof value === "object" ? JSON.stringify(value) : value);
        });
        formData.append("farmerPhoto", farmerPhoto);
        await api.post("/users", formData);
      } else {
        await api.post("/users", payload);
      }
      setSuccess(true);
    } catch (err) {
      setError(t(err.response?.data?.message || "Registration failed. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const passwordStrength = (() => {
    const password = form.password;
    let score = 0;
    if (password.length >= 8) score += 1;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
    if (/\d/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;
    return score;
  })();
  const phoneValid = /^01[3-9]\d{8}$/.test(form.mobile);

  const addressFields = (prefix, address, disabled = false) => (
    <div className="signup-grid">
      {[
        ["village", "Village"],
        ["postOffice", "Post office"],
        ["upzilla", "Upazila"],
        ["district", "District"],
      ].map(([key, label]) => (
        <Field
          key={key}
          name={`${prefix}_${key}`}
          label={label}
          value={address[key]}
          onChange={handleChange}
          disabled={disabled}
        />
      ))}
    </div>
  );

  return (
    <div className="signup-page">
      <div className={`signup-card auth-card${success ? " signup-card--success" : ""}`}>
        <header className="signup-header">
          <img className="signup-logo" src="/logos/c.png" alt={t("Government of Bangladesh")} />
          <div>
            <h1 className="signup-title">
              Program on Agricultural and Rural Transformation for Nutrition,
              Entrepreneurship, and Resilience in Bangladesh
            </h1>
            <div className="signup-partner">PARTNER</div>
          </div>
          <img className="signup-logo" src="/logos/b.png" alt={t("Department of Agricultural Extension")} />
        </header>

        {success ? (
          <section className="signup-success" role="status">
            <span className="signup-success-icon" aria-hidden="true">✓</span>
            <h2>{t("Account created")}</h2>
            <p>{t("Your registration is complete. Sign in to continue to the GAP Certification Portal.")}</p>
            <button type="button" className="signup-btn" onClick={() => navigate("/login")}>{t("Go to login")}</button>
          </section>
        ) : (
          <>
            <h2 className="signup-banner">{t("Create account")}</h2>
            <p className="signup-subtitle">{t("GAP Certification Portal")}</p>

            <nav className="signup-progress" aria-label={t("Registration progress")}>
              {steps.map((label, index) => (
                <div className={`signup-progress-step${index <= step ? " active" : ""}`} key={label}>
                  <span>{index < step ? "✓" : num(index + 1)}</span>
                  <small>{t(label)}</small>
                </div>
              ))}
            </nav>

            {step < 3 ? (
              <form onSubmit={handleNext} noValidate={false}>
                {step === 0 && (
                  <section className="signup-section signup-step-panel">
                    <span className="signup-section-title">{t("Personal information")}</span>
                    <div className="signup-grid">
                      <Field name="name" label="Full name" autoComplete="name" value={form.name} onChange={handleChange} />
                      <Field name="farmerId" label="Farmer ID" value={form.farmerId} onChange={handleChange} maxLength={100} />
                      <Field name="groupName" label="Group name" value={form.groupName} onChange={handleChange} />
                      <Field name="fatherName" label="Father’s name" value={form.fatherName} onChange={handleChange} />
                      <Field name="motherName" label="Mother’s name" value={form.motherName} onChange={handleChange} />
                    </div>
                    <div className="signup-photo-upload">
                      <label htmlFor="farmer-photo">{t("Farmer photo")} <span>({t("optional, JPG/PNG/WebP, up to 5 MB")})</span></label>
                      <input id="farmer-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFarmerPhotoChange} />
                      {farmerPhotoPreview && (
                        <img className="signup-photo-preview" src={farmerPhotoPreview} alt={t("Farmer photo preview")} />
                      )}
                    </div>
                  </section>
                )}

                {step === 1 && (
                  <section className="signup-section signup-step-panel">
                    <span className="signup-section-title">{t("Contact & account")}</span>
                    <div className="signup-grid">
                      <Field
                        name="mobile"
                        label="Bangladesh mobile number"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel"
                        pattern="01[3-9][0-9]{8}"
                        title={t("Enter a Bangladesh mobile number, e.g. 01712345678")}
                        value={form.mobile}
                        onChange={handleChange}
                      />
                      <Field
                        name="email"
                        label="Email"
                        type="email"
                        autoComplete="email"
                        value={form.email}
                        onChange={handleChange}
                      />
                      <Field name="website" label="Website (optional)" required={false} value={form.website} onChange={handleChange} />
                      <div className="signup-password-wrap">
                        <Field
                          name="password"
                          label="Password"
                          type={showPass ? "text" : "password"}
                          autoComplete="new-password"
                          minLength={8}
                          value={form.password}
                          onChange={handleChange}
                        />
                        <button type="button" className="signup-toggle" onClick={() => setShowPass((shown) => !shown)}>
                          {showPass ? t("Hide") : t("Show")}
                        </button>
                      </div>
                      <Field
                        name="confirmPassword"
                        label="Confirm password"
                        type={showPass ? "text" : "password"}
                        autoComplete="new-password"
                        minLength={8}
                        value={form.confirmPassword}
                        onChange={handleChange}
                      />
                    </div>
                    <div className="password-meter" aria-label={t("Password strength: {n} out of 4", { n: passwordStrength })}>
                      <div className={`password-meter-fill strength-${passwordStrength}`} />
                    </div>
                    <p className="password-hint">
                      {t(form.password.length === 0 ? "Use at least 8 characters; mix letters, numbers, and symbols." :
                        passwordStrength < 2 ? "Weak password — add length and a mix of character types." :
                          passwordStrength < 4 ? "Good start — adding a number and symbol makes it stronger." : "Strong password.")}
                    </p>
                    {form.mobile && !phoneValid && <p className="field-hint field-hint--error">{t("Use a Bangladesh mobile number such as 01712345678.")}</p>}
                  </section>
                )}

                {step === 2 && (
                  <>
                    <div className="signup-address-row">
                      <section className="signup-section signup-step-panel">
                        <span className="signup-section-title">{t("Permanent address")}</span>
                        {addressFields("perm", form.permanentAddress)}
                      </section>
                      <section className="signup-section signup-step-panel">
                        <span className="signup-section-title">{t("Present address")}</span>
                        {addressFields("present", form.presentAddress, sameAddress)}
                      </section>
                    </div>
                    <label className="signup-check">
                      <input type="checkbox" checked={sameAddress} onChange={handleSameAddress} />
                      {t("Present address is the same as permanent address")}
                    </label>
                  </>
                )}

                {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
                <div className="signup-step-actions">
                  {step > 0 && <button type="button" className="signup-back-btn" onClick={() => { setError(""); setStep((current) => current - 1); }}>{t("Back")}</button>}
                  <button type="submit" className="signup-btn">
                    {step === 2 ? t("Review details") : t("Continue")}
                  </button>
                </div>
              </form>
            ) : (
              <section className="signup-review">
                <h3>{t("Review your details")}</h3>
                <p>{t("Check that everything is correct before creating your account.")}</p>
                <dl>
                  <div><dt>{t("Name")}</dt><dd>{form.name}</dd></div>
                  <div><dt>{t("Farmer ID")}</dt><dd>{form.farmerId}</dd></div>
                  <div><dt>{t("Group")}</dt><dd>{form.groupName}</dd></div>
                  <div><dt>{t("Mobile")}</dt><dd>{form.mobile}</dd></div>
                  <div><dt>{t("Email")}</dt><dd>{form.email}</dd></div>
                  <div><dt>{t("Permanent address")}</dt><dd>{Object.values(form.permanentAddress).filter(Boolean).join(", ")}</dd></div>
                  <div><dt>{t("Present address")}</dt><dd>{Object.values(form.presentAddress).filter(Boolean).join(", ")}</dd></div>
                  <div><dt>{t("Farmer photo")}</dt><dd>{farmerPhoto ? farmerPhoto.name : t("Not provided")}</dd></div>
                </dl>
                {farmerPhotoPreview && <img className="signup-photo-preview signup-review-photo" src={farmerPhotoPreview} alt={t("Farmer photo preview")} />}
                {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
                <div className="signup-step-actions">
                  <button type="button" className="signup-back-btn" onClick={() => { setError(""); setStep(2); }}>{t("Edit details")}</button>
                  <button type="button" className="signup-btn" onClick={handleSubmit} disabled={loading}>
                    {loading ? <><span className="auth-spinner" /> {t("Creating account…")}</> : t("Create account")}
                  </button>
                </div>
              </section>
            )}

            <p className="signup-switch">
              {t("Already registered?")} <Link to="/login">{t("Sign in")}</Link>
            </p>
          </>
        )}

        <footer className="signup-footer">
          <div className="signup-footer-item">
            <img src="/logos/a.png" alt="ARMS" className="signup-footer-logo" />
            <div className="signup-footer-text"><strong>AR MALIK SEEDS PVT. LTD.</strong></div>
          </div>
          <div className="signup-footer-item">
            <img src="/logos/d.png" alt="Matrix" className="signup-footer-logo signup-footer-logo--matrix" />
            <div className="signup-footer-text"><strong>MATRIX BUSINESS DEVELOPMENT LTD</strong></div>
          </div>
        </footer>
      </div>
    </div>
  );
}
