import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import connectDB from "./config/db.js";
import User from "./model/user.js";
import PFS from "./model/pfs.js";
import Firm from "./model/firm.js";
import Shipment from "./model/shipment.js";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import crypto from "crypto";
import nodemailer from "nodemailer";
import { v2 as cloudinary } from "cloudinary";
import PDFDocument from "pdfkit";
import { renderBanglaFirmPdf } from "./firmPdfBn.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const app = express();
app.use(cors());
const logFirmRequestBodies = process.env.LOG_FIRM_REQUEST_BODIES === "true";
const sensitiveRequestField = /(password|token|secret|authorization|email|mobile|phone|address|name|signature)/i;

const sanitizeRequestBody = (value, key = "") => {
  if (sensitiveRequestField.test(key)) return "[REDACTED]";
  if (Array.isArray(value)) return value.map((item) => sanitizeRequestBody(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([childKey, childValue]) => [
        childKey,
        sanitizeRequestBody(childValue, childKey),
      ]),
    );
  }
  if (typeof value === "string" && value.length > 2000) {
    return `${value.slice(0, 2000)}...[truncated]`;
  }
  return value;
};

const summarizeRequestValue = (value, key) => {
  if (sensitiveRequestField.test(key)) {
    return { type: typeof value, redacted: true };
  }
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return {
        type: "json-string",
        valueType: parsed === null ? "null" : Array.isArray(parsed) ? "array" : typeof parsed,
        ...(parsed && typeof parsed === "object"
          ? { keys: Object.keys(parsed), ...(Array.isArray(parsed) ? { length: parsed.length } : {}) }
          : {}),
      };
    } catch {
      return { type: "string", length: value.length };
    }
  }
  if (Array.isArray(value)) return { type: "array", length: value.length };
  if (value && typeof value === "object") {
    return { type: "object", keys: Object.keys(value) };
  }
  return { type: typeof value };
};

const summarizeRequestBody = (body = {}) =>
  Object.fromEntries(
    Object.entries(body).map(([key, value]) => [key, summarizeRequestValue(value, key)]),
  );

const logFirmRequestError = (req, error, statusCode) => {
  const logEntry = {
    event: "firm_request_error",
    requestId: req.requestId,
    method: req.method,
    path: req.path,
    statusCode,
    message: error.message,
    bodyFields: summarizeRequestBody(req.body),
  };
  if (logFirmRequestBodies) logEntry.body = sanitizeRequestBody(req.body);
  console.error(JSON.stringify(logEntry));
};

app.use((req, res, next) => {
  if (
    !["POST", "PUT", "DELETE"].includes(req.method) ||
    !/^\/firms(?:\/[^/]+)?\/?$/.test(req.path)
  ) {
    return next();
  }

  req.requestId = crypto.randomUUID();
  res.setHeader("X-Request-Id", req.requestId);
  const startedAt = Date.now();
  res.on("finish", () => {
    const logEntry = {
      event: "firm_request",
      requestId: req.requestId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      durationMs: Date.now() - startedAt,
      contentType: req.get("content-type"),
      bodyFields: summarizeRequestBody(req.body),
      ...(req.file
        ? { file: { fieldName: req.file.fieldname, mimetype: req.file.mimetype, size: req.file.size } }
        : {}),
    };
    if (logFirmRequestBodies) logEntry.body = sanitizeRequestBody(req.body);
    console.info(JSON.stringify(logEntry));
  });
  next();
});
app.use(express.json());

const requireAuth = (req, res, next) => {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ message: "Authentication required" });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (typeof payload !== "object" || !payload.id) {
      return res.status(401).json({ message: "Invalid or expired session" });
    }
    req.userId = payload.id;
    next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired session" });
  }
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const smtpConfigured = Boolean(
  process.env.SMTP_HOST &&
  process.env.SMTP_USER &&
  process.env.SMTP_PASS &&
  (process.env.SMTP_FROM || process.env.SMTP_USER),
);
const mailer = smtpConfigured
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })
  : null;

// Email: on Render's free plan outgoing SMTP is blocked, so prefer an HTTPS email API (Brevo).
// SMTP stays as a fallback for local development.
const brevoSender = process.env.MAIL_FROM || process.env.SMTP_FROM || process.env.SMTP_USER;
const brevoConfigured = Boolean(process.env.BREVO_API_KEY && brevoSender);
const mailConfigured = brevoConfigured || Boolean(mailer);
const sendMail = async ({ to, subject, text, html }) => {
  if (brevoConfigured) {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": process.env.BREVO_API_KEY,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: { email: brevoSender, name: process.env.MAIL_FROM_NAME || "GAP Certification Portal" },
        to: [{ email: to }],
        subject,
        textContent: text,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      throw new Error(`Brevo ${response.status}: ${(await response.text()).slice(0, 200)}`);
    }
    return;
  }
  await mailer.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, text, html });
};

const uploadToCloudinary = (buffer) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: "partner/firms", resource_type: "auto" },
      (error, result) => (error ? reject(error) : resolve(result)),
    );
    stream.end(buffer);
  });

await connectDB();

// Plots: every firm record is a numbered plot (Plot 1, Plot 2 ...) per user.
// Records saved before plots existed get numbered here, oldest first.
const assignMissingPlotNumbers = async () => {
  const numbered = await Firm.find({ plotNumber: { $type: "number" } }).select("user plotNumber").lean();
  const lastByUser = new Map();
  numbered.forEach((firm) => {
    const key = String(firm.user);
    lastByUser.set(key, Math.max(lastByUser.get(key) || 0, firm.plotNumber));
  });
  const missing = await Firm.find({ plotNumber: { $exists: false } }).sort({ createdAt: 1 }).select("user").lean();
  for (const firm of missing) {
    const key = String(firm.user);
    const plotNumber = (lastByUser.get(key) || 0) + 1;
    lastByUser.set(key, plotNumber);
    await Firm.updateOne({ _id: firm._id }, { $set: { plotNumber } }, { timestamps: false });
  }
  if (missing.length) console.log(`Assigned plot numbers to ${missing.length} existing record(s)`);
};
try {
  await assignMissingPlotNumbers();
} catch (error) {
  console.error("Plot numbering failed:", error.message);
}

const nextPlotNumber = async (userId) => {
  const last = await Firm.findOne({ user: userId, plotNumber: { $type: "number" } })
    .sort({ plotNumber: -1 })
    .select("plotNumber")
    .lean();
  return (last?.plotNumber || 0) + 1;
};

app.post("/users", async (req, res) => {
  try {
    if (typeof req.body.password !== "string" || req.body.password.length < 8) {
      return res.status(400).json({ message: "Password must be at least 8 characters" });
    }
    const hashedPassword = await bcrypt.hash(req.body.password, 10);
    const user = await User.create({
      name: req.body.name,
      groupName: req.body.groupName,
      fatherName: req.body.fatherName,
      motherName: req.body.motherName,
      permanentAddress: req.body.permanentAddress,
      presentAddress: req.body.presentAddress,
      mobile: req.body.mobile,
      email: req.body.email,
      website: req.body.website,
      password: hashedPassword,
    });
    res.status(201).json({ id: user._id, name: user.name, email: user.email });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "An account with this email already exists" });
    }
    res.status(error.name === "ValidationError" ? 400 : 500).json({ message: error.message });
  }
});

app.post("/forgot-password", async (req, res) => {
  if (!mailConfigured) {
    return res.status(503).json({ message: "Password reset email is not configured on this server" });
  }

  const email = String(req.body.email || "").trim().toLowerCase();
  if (!email) return res.status(400).json({ message: "Email is required" });

  try {
    const user = await User.findOne({ email });
    if (user) {
      const token = crypto.randomBytes(32).toString("hex");
      user.resetPasswordToken = crypto.createHash("sha256").update(token).digest("hex");
      user.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000);
      await user.save();

      const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "");
      // Link goes through "/" so it works even without a static-site rewrite rule
      const resetUrl = `${clientUrl}/?resetToken=${token}`;
      await sendMail({
        to: user.email,
        subject: "Reset your GAP Certification Portal password",
        text: `Use this link within one hour to reset your password: ${resetUrl}`,
        html: `<p>Use this link within one hour to reset your password:</p><p><a href="${resetUrl}">Reset password</a></p>`,
      });
    }
    res.json({ message: "If an account exists for that email, a reset link has been sent." });
  } catch (error) {
    console.error("Password reset email could not be sent:", error.message);
    res.status(503).json({ message: "Password reset email could not be sent. Please try again later." });
  }
});

app.post("/reset-password/:token", async (req, res) => {
  const { password } = req.body;
  if (typeof password !== "string" || password.length < 8) {
    return res.status(400).json({ message: "Password must be at least 8 characters" });
  }

  try {
    const resetPasswordToken = crypto
      .createHash("sha256")
      .update(req.params.token)
      .digest("hex");
    const user = await User.findOne({
      resetPasswordToken,
      resetPasswordExpires: { $gt: new Date() },
    });
    if (!user) return res.status(400).json({ message: "This password reset link is invalid or expired" });

    user.password = await bcrypt.hash(password, 10);
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();
    res.json({ message: "Password reset successfully. You can now log in." });
  } catch (error) {
    console.error("Password could not be reset:", error.message);
    res.status(500).json({ message: "Unable to reset the password right now" });
  }
});

app.post("/pfs", async (req, res) => {
  try {
    const doc = await PFS.create(req.body);
    res.status(201).json(doc);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.delete("/pfs/:id", async (req, res) => {
  try {
    const deleted = await PFS.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: "Record not found" });
    res.json({ message: "Deleted successfully", deleted });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/login", async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const { password } = req.body;
    if (!email || typeof password !== "string") {
      return res.status(401).json({ message: "Invalid credentials" });
    }
    const user = await User.findOne({ email }).select("+password");
    if (!user) return res.status(401).json({ message: "Invalid credentials" });
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ message: "Invalid credentials" });
    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "1d" });
    res.json({ token, user: { id: user._id, name: user.name, email: user.email } });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

const firmObjectFields = [
  "firmBoundary",
  "soilNutrients",
  "phTest",
  "soilSalinity",
  "soilMore",
  "gmo",
  "fertilizer",
  "irrigation",
  "agrochemicals",
  "intercultural",
  "harvestStorage",
  "workerHealth",
  "traceability",
  "training",
  "otherFarmInfo",
  "harvestMgmt",
  "otherRisk",
  "previousYears",
  "inputStock",
  "farmInspection",
  "otherInfo",
];
const requiredFirmCards = [
  ["gmo", "GMO Products"],
  ["fertilizer", "Fertilizer"],
  ["irrigation", "Irrigation / Water"],
  ["agrochemicals", "Agrochemicals / Pesticides"],
  ["intercultural", "Other Intercultural Operations"],
  ["harvestStorage", "Harvesting & Post-harvest Handling"],
  ["workerHealth", "Worker Health Care"],
  ["traceability", "Traceability"],
  ["training", "Producer / Farmer Training"],
  ["otherFarmInfo", "Other Farm Information"],
  ["harvestMgmt", "Crop Harvest & Post-harvest Management"],
  ["otherRisk", "Other Risk Identification"],
  ["previousYears", "Previous 2 Years' Production Info"],
  ["inputStock", "Input Purchase & Stock"],
  ["farmInspection", "Farm Inspection"],
  ["otherInfo", "Other Information"],
];

const hasFirmCardContent = (value) => {
  if (Array.isArray(value)) return value.some(hasFirmCardContent);
  if (value && typeof value === "object") return Object.values(value).some(hasFirmCardContent);
  return value !== undefined && value !== null && String(value).trim() !== "";
};

const hasCompleteFirmRows = (value) => {
  if (Array.isArray(value)) {
    return value.every((item) => {
      if (item && typeof item === "object" && !Array.isArray(item)) {
        const cells = Object.values(item);
        if (cells.some(hasFirmCardContent) && !cells.every(hasFirmCardContent)) return false;
      }
      return hasCompleteFirmRows(item);
    });
  }
  if (value && typeof value === "object") {
    return Object.values(value).every(hasCompleteFirmRows);
  }
  return true;
};

const parseFirmBody = (body, existingFirm = null) => {
  const data = { ...body };
  firmObjectFields.forEach((key) => {
    if (typeof data[key] === "string") {
      try {
        data[key] = JSON.parse(data[key]);
      } catch {
        const error = new Error(`Invalid ${key} data`);
        error.statusCode = 400;
        error.field = key;
        throw error;
      }
    }
    if (
      data[key] !== undefined &&
      (!data[key] || typeof data[key] !== "object" || Array.isArray(data[key]))
    ) {
      const error = new Error(`${key} data must be an object`);
      error.statusCode = 400;
      error.field = key;
      throw error;
    }
  });
  const validationData = existingFirm
    ? { ...existingFirm.toObject(), ...data }
    : data;
  const missingCardEntries = requiredFirmCards
    .filter(([key]) => !hasFirmCardContent(validationData[key]));
  const incompleteRowEntries = requiredFirmCards
    .filter(([key]) => hasFirmCardContent(validationData[key]) && !hasCompleteFirmRows(validationData[key]));
  const missingCards = missingCardEntries.map(([, title]) => title);
  const incompleteRows = incompleteRowEntries.map(([, title]) => title);
  if (incompleteRows.length) {
    const error = new Error(`Complete every started table row. Review: ${incompleteRows.join(", ")}`);
    error.statusCode = 400;
    error.cardKeys = incompleteRowEntries.map(([key]) => key);
    throw error;
  }
  if (missingCards.length) {
    const error = new Error(`Complete at least one field in each required card. Missing: ${missingCards.join(", ")}`);
    error.statusCode = 400;
    error.cardKeys = missingCardEntries.map(([key]) => key);
    throw error;
  }
  delete data.user;
  delete data.plotNumber;
  delete data._id;
  delete data.createdAt;
  delete data.updatedAt;
  delete data.__v;
  return data;
};

const firmErrorResponse = (error, requestId) => {
  const fieldErrors = error.name === "ValidationError"
    ? Object.values(error.errors || {}).map(({ path, message }) => ({ field: path, message }))
    : error.name === "CastError" && error.path
      ? [{ field: error.path, message: error.message }]
      : [];
  return {
    message: error.message,
    ...(error.field ? { field: error.field } : {}),
    ...(error.cardKeys ? { cardKeys: error.cardKeys } : {}),
    ...(fieldErrors.length ? { fieldErrors } : {}),
    requestId,
  };
};

app.post("/firms", requireAuth, upload.single("firmLayout"), async (req, res) => {
  try {
    const data = { ...parseFirmBody(req.body), user: req.userId };
    if (req.file) {
      const result = await uploadToCloudinary(req.file.buffer);
      data.firmLayout = result.secure_url;
    }
    let firm;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        firm = await Firm.create({ ...data, plotNumber: await nextPlotNumber(req.userId) });
        break;
      } catch (error) {
        // two saves at once can pick the same number: the unique index rejects one, so try the next number
        if (error.code !== 11000 || attempt === 4) throw error;
      }
    }
    res.status(201).json(firm);
  } catch (error) {
    const status = error.statusCode || (error.name === "ValidationError" ? 400 : 500);
    logFirmRequestError(req, error, status);
    res.status(status).json(firmErrorResponse(error, req.requestId));
  }
});

app.get("/firms", requireAuth, async (req, res) => {
  try {
    const firms = await Firm.find({ user: req.userId }).sort({ plotNumber: 1, createdAt: 1 });
    res.json(firms);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.get("/firms/:id", requireAuth, async (req, res) => {
  try {
    const firm = await Firm.findOne({ _id: req.params.id, user: req.userId });
    if (!firm) return res.status(404).json({ message: "Not found" });
    res.json(firm);
  } catch (err) {
    const status = err.name === "CastError" ? 400 : 500;
    res.status(status).json({ message: err.message });
  }
});

app.put("/firms/:id", requireAuth, upload.single("firmLayout"), async (req, res) => {
  try {
    const existingFirm = await Firm.findOne({ _id: req.params.id, user: req.userId });
    if (!existingFirm) return res.status(404).json({ message: "Firm record not found" });
    const data = parseFirmBody(req.body, existingFirm);
    if (req.file) {
      const result = await uploadToCloudinary(req.file.buffer);
      data.firmLayout = result.secure_url;
    }
    const firm = await Firm.findOneAndUpdate(
      { _id: req.params.id, user: req.userId },
      { $set: data },
      { new: true, runValidators: true },
    );
    if (!firm) return res.status(404).json({ message: "Firm record not found" });
    res.json(firm);
  } catch (error) {
    const status = error.statusCode || (["ValidationError", "CastError"].includes(error.name) ? 400 : 500);
    logFirmRequestError(req, error, status);
    res.status(status).json(firmErrorResponse(error, req.requestId));
  }
});

app.delete("/firms/:id", requireAuth, async (req, res) => {
  try {
    const firm = await Firm.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!firm) return res.status(404).json({ message: "Firm record not found" });
    res.json({ message: "Firm record deleted" });
  } catch (error) {
    const status = error.name === "CastError" ? 400 : 500;
    res.status(status).json({ message: error.message });
  }
});

app.get("/firms/:id/pdf", requireAuth, async (req, res) => {
  try {
    const firm = await Firm.findOne({ _id: req.params.id, user: req.userId });
    if (!firm) return res.status(404).send("Not found");

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="firm-${firm._id}.pdf"`);

    const doc = new PDFDocument({ margin: 40, size: "A4" });
    doc.pipe(res);

    doc.fontSize(20).fillColor("#1f2a6b").text(firm.plotNumber ? `Plot ${firm.plotNumber} - Firm Record` : "Firm Record", { align: "center" });
    doc.moveDown(0.5);
    doc.fontSize(10).fillColor("#8a8170").text(`Generated: ${new Date().toLocaleString()}`, { align: "center" });
    doc.moveDown();

    const PAGE_BOTTOM = 760;
    const col1X = 40;
    const col2X = 218;
    const col1W = 170;
    const col2W = 337;
    const tableWidth = col2X + col2W - col1X;
    const headerHeight = 20;

    const drawHeader = (y) => {
      doc.rect(col1X, y, tableWidth, headerHeight).fillAndStroke("#1f2a6b", "#1f2a6b");
      doc.fillColor("#fff").fontSize(10).font("Helvetica-Bold");
      doc.text("Field", col1X + 6, y + 5, { width: col1W - 12 });
      doc.text("Value", col2X + 6, y + 5, { width: col2W - 12 });
    };

    const drawTable = (title, rows) => {
      const filtered = rows.filter(([, v]) => v !== undefined && v !== null && v !== "");
      if (filtered.length === 0) return;

      if (doc.y > 700) doc.addPage();

      doc.fontSize(14).fillColor("#1f2a6b").text(title, { underline: true });
      doc.moveDown(0.4);

      let y = doc.y;
      drawHeader(y);
      y += headerHeight;
      filtered.forEach(([k, v], i) => {
        const label = String(k);
        const value = typeof v === "object" ? JSON.stringify(v) : String(v);
        doc.font("Helvetica-Bold").fontSize(9);
        const labelHeight = doc.heightOfString(label, { width: col1W - 12 });
        doc.font("Helvetica").fontSize(9);
        const valueHeight = doc.heightOfString(value, { width: col2W - 12 });
        const rowHeight = Math.max(18, labelHeight + 8, valueHeight + 8);

        if (y + rowHeight > PAGE_BOTTOM) {
          doc.addPage();
          y = 40;
          drawHeader(y);
          y += headerHeight;
        }
        const bg = i % 2 === 0 ? "#f7f3e8" : "#ffffff";
        doc.rect(col1X, y, tableWidth, rowHeight).fillAndStroke(bg, "#d8ccb0");
        doc.fillColor("#1f2a6b").font("Helvetica-Bold").fontSize(9);
        doc.text(label, col1X + 6, y + 4, { width: col1W - 12 });
        doc.fillColor("#000").font("Helvetica").fontSize(9);
        doc.text(value, col2X + 6, y + 4, { width: col2W - 12 });
        y += rowHeight;
      });
      doc.y = y + 10;
      doc.moveDown(0.6);
    };

    drawTable("Firm History & Management", [
      ["Firm Line Number", firm.firmLineNumber],
      ["Firm Mouza", firm.firmMouza],
      ["Union", firm.union],
      ["Upzilla", firm.upzilla],
      ["District", firm.district],
      ["Firm Boundary (East)", firm.firmBoundary?.east],
      ["Firm Boundary (West)", firm.firmBoundary?.west],
      ["Firm Boundary (North)", firm.firmBoundary?.north],
      ["Firm Boundary (South)", firm.firmBoundary?.south],
      ["Nearby Firms Description", firm.nearbyFirmsDescription],
      ["Hazardous Installations Nearby", firm.nearbyHazardous],
      ["FMP or ICS", firm.fmpOrIcs],
      ["Firm Establishment Year", firm.firmEstablishmentYear],
      ["Firm Ownership", firm.firmOwnership],
      ["Land Area (Decimals)", firm.landAreaDecimals],
      ["Soil Type", firm.soilType],
      ["Production Type", firm.productionType],
      ["Crops Produced", firm.cropsProduced],
      ["Number of Trees/Gardens", firm.numberOfTreesOrGardens],
    ]);

    drawTable("Soil Testing Info", [
      ["Soil Nutrients - Status", firm.soilNutrients?.status],
      ["Soil Nutrients - Test Date", firm.soilNutrients?.testDate],
      ["Soil Nutrients - Tested By", firm.soilNutrients?.testedBy],
      ["Soil Nutrients - Testing Fee", firm.soilNutrients?.testingFee],
      ["Soil Nutrients - Other Measures", firm.soilNutrients?.otherMeasures],
      ["pH Test - Status", firm.phTest?.status],
      ["pH Test - Test Date", firm.phTest?.testDate],
      ["pH Test - Tested By", firm.phTest?.testedBy],
      ["pH Test - Testing Fee", firm.phTest?.testingFee],
      ["pH Test - Other Measures", firm.phTest?.otherMeasures],
      ["Soil Salinity - Status", firm.soilSalinity?.status],
      ["Soil Salinity - Test Date", firm.soilSalinity?.testDate],
      ["Soil Salinity - Tested By", firm.soilSalinity?.testedBy],
      ["Soil Salinity - Testing Fee", firm.soilSalinity?.testingFee],
      ["Soil Salinity - Other Measures", firm.soilSalinity?.otherMeasures],
    ]);

    drawTable("Plantation & Sowing Equipment", [
      ["Purchased Seed Qty", firm.purchasedSeedQty],
      ["Seller Name", firm.sellerName],
      ["Seller Address", firm.sellerAddress],
      ["Purchase Date", firm.purchaseDate],
      ["Price", firm.price],
      ["Variety Name", firm.varietyName],
      ["Germination Rate", firm.germinationRate],
      ["Purity Rate", firm.purityRate],
      ["Healthy Status", firm.healthyStatus],
      ["Sower Name", firm.sowerName],
      ["Sowing Date", firm.sowingDate],
      ["Sowing Distance", firm.sowingDistance],
      ["Seed Needed per Decimal", firm.seedNeededPerDecimal],
      ["Suggestor Name", firm.suggestorName],
    ]);

    const formatPdfLabel = (key) =>
      key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, (letter) => letter.toUpperCase());
    const flattenPdfSection = (value, label, rows) => {
      if (value === undefined || value === null || value === "") return;
      if (Array.isArray(value)) {
        value.forEach((item, index) => flattenPdfSection(item, `${label} ${index + 1}`, rows));
        return;
      }
      if (typeof value === "object") {
        Object.entries(value).forEach(([key, item]) =>
          flattenPdfSection(item, `${label} — ${formatPdfLabel(key)}`, rows),
        );
        return;
      }
      rows.push([label, String(value)]);
    };
    const additionalSections = [
      ["Soil Risk Identification", firm.soilMore],
      ["GMO Products", firm.gmo],
      ["Fertilizer (Chemical / Organic)", firm.fertilizer],
      ["Irrigation / Water", firm.irrigation],
      ["Agrochemicals / Pesticides", firm.agrochemicals],
      ["Other Intercultural Operations", firm.intercultural],
      ["Harvesting & Post-harvest Handling", firm.harvestStorage],
      ["Worker Health Care", firm.workerHealth],
      ["Traceability", firm.traceability],
      ["Producer / Farmer Training", firm.training],
      ["Other Farm Information", firm.otherFarmInfo],
      ["Crop Harvest & Post-harvest Management", firm.harvestMgmt],
      ["Other Risk Identification", firm.otherRisk],
      ["Previous 2 Years' Production Info", firm.previousYears],
      ["Input Purchase & Stock", firm.inputStock],
      ["Farm Inspection", firm.farmInspection],
      ["Other Information", firm.otherInfo],
    ];
    additionalSections.forEach(([title, section]) => {
      const rows = [];
      flattenPdfSection(section, title, rows);
      drawTable(title, rows);
    });

    doc.end();
  } catch (err) {
    res.status(500).send(err.message);
  }
});

// Bangla version of the firm PDF (official Producer Register layout)
app.get("/firms/:id/pdf-bn", requireAuth, async (req, res) => {
  try {
    const firm = await Firm.findOne({ _id: req.params.id, user: req.userId });
    if (!firm) return res.status(404).send("Not found");
    const user = await User.findById(req.userId);

    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 40, left: 40, right: 40, bottom: 10 },
      bufferPages: true,
      info: { Title: `Producer Register - Plot ${firm.plotNumber || ""}` },
    });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    const finished = new Promise((resolve, reject) => {
      doc.on("end", resolve);
      doc.on("error", reject);
    });
    // Build the whole file first, so a failure returns an error instead of a half-written PDF
    await renderBanglaFirmPdf(doc, { firm: firm.toObject(), user: user ? user.toObject() : null });
    doc.end();
    await finished;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="plot-${firm.plotNumber || firm._id}-bangla.pdf"`);
    res.send(Buffer.concat(chunks));
  } catch (err) {
    console.error("Bangla PDF failed:", err.message);
    res.status(500).send("Unable to create the Bangla PDF.");
  }
});

// ---------- Delivery labels (QR) ----------
// Short code printed on the package. No 0/O/1/I so it is easy to read and type by hand.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const makeShipmentCode = () =>
  "PRT-" + Array.from({ length: 8 }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join("");

const todayInDhaka = () => new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);

const formatAddress = (address = {}) =>
  [address.village, address.postOffice, address.upzilla, address.district].filter(Boolean).join(", ");

app.post("/shipments", requireAuth, async (req, res) => {
  try {
    const { firmId, crop, quantity, harvestDate } = req.body || {};
    const cropName = String(crop || "").trim();
    const quantityKg = Number(quantity);

    if (!firmId) return res.status(400).json({ message: "Select a plot." });
    if (!cropName || cropName.length > 80) return res.status(400).json({ message: "Select or enter the vegetable (up to 80 characters)." });
    if (!Number.isFinite(quantityKg) || quantityKg <= 0 || quantityKg > 1000000) {
      return res.status(400).json({ message: "Enter a quantity in kg greater than 0." });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(harvestDate || "")) || Number.isNaN(Date.parse(harvestDate))) {
      return res.status(400).json({ message: "Select the harvest date." });
    }
    if (harvestDate > todayInDhaka()) {
      return res.status(400).json({ message: "Harvest date cannot be in the future." });
    }

    const firm = await Firm.findOne({ _id: firmId, user: req.userId });
    if (!firm) return res.status(404).json({ message: "Plot not found." });
    const user = await User.findById(req.userId);
    if (!user) return res.status(401).json({ message: "Invalid or expired session" });

    const plot = firm.toObject();
    ["user", "__v"].forEach((key) => delete plot[key]);

    const producer = {
      name: user.name,
      groupName: user.groupName,
      address: formatAddress(user.presentAddress),
      mobile: user.mobile,
    };

    let shipment;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        shipment = await Shipment.create({
          code: makeShipmentCode(),
          user: req.userId,
          firm: firm._id,
          plotNumber: firm.plotNumber,
          crop: cropName,
          quantityKg,
          harvestDate,
          producer,
          plot,
        });
        break;
      } catch (error) {
        if (error.code !== 11000 || attempt === 4) throw error;
      }
    }
    res.status(201).json({
      _id: shipment._id,
      code: shipment.code,
      plotNumber: shipment.plotNumber,
      crop: shipment.crop,
      quantityKg: shipment.quantityKg,
      harvestDate: shipment.harvestDate,
      producer: shipment.producer,
      createdAt: shipment.createdAt,
    });
  } catch (error) {
    const status = error.name === "CastError" || error.name === "ValidationError" ? 400 : 500;
    res.status(status).json({ message: status === 400 ? "Invalid shipment details." : error.message });
  }
});

// The logged-in user's own labels (newest first), without the heavy plot snapshot
app.get("/shipments", requireAuth, async (req, res) => {
  try {
    const shipments = await Shipment.find({ user: req.userId })
      .sort({ createdAt: -1 })
      .limit(200)
      .select("code plotNumber crop quantityKg harvestDate producer createdAt")
      .lean();
    res.json(shipments);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Public scan endpoint: no login. Returns the frozen plot data + producer contact, never the
// producer's email, password or user id.
const scanHits = new Map();
app.set("trust proxy", 1);
const scanRateLimit = (req, res, next) => {
  const now = Date.now();
  const entry = scanHits.get(req.ip);
  if (!entry || entry.reset < now) {
    scanHits.set(req.ip, { count: 1, reset: now + 60 * 1000 });
    return next();
  }
  entry.count += 1;
  if (entry.count > 60) return res.status(429).json({ message: "Too many requests. Please wait a minute." });
  next();
};
setInterval(() => {
  const now = Date.now();
  scanHits.forEach((entry, ip) => entry.reset < now && scanHits.delete(ip));
}, 5 * 60 * 1000).unref();

app.get("/public/shipments/:code", scanRateLimit, async (req, res) => {
  try {
    const code = String(req.params.code || "").trim().toUpperCase();
    if (!/^PRT-[A-Z0-9]{8}$/.test(code)) return res.status(404).json({ message: "Label not found." });
    const shipment = await Shipment.findOne({ code }).select("-user -firm -__v").lean();
    if (!shipment) return res.status(404).json({ message: "Label not found." });
    ["_id", "user", "firm", "__v"].forEach((key) => delete shipment[key]);
    if (shipment.plot) ["user", "__v"].forEach((key) => delete shipment.plot[key]);
    res.json(shipment);
  } catch (error) {
    res.status(500).json({ message: "Unable to load this label." });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});