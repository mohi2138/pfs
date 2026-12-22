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
import mongoose from "mongoose";
import nodemailer from "nodemailer";
import { v2 as cloudinary } from "cloudinary";
import PDFDocument from "pdfkit";
import { renderEnglishFirmPdf } from "./firmPdf.js";
import { computeSafety } from "./safety.js";
import { renderBanglaFirmPdf } from "./firmPdfBn.js";
import Inspector from "./model/inspector.js";
import InspectionNote from "./model/inspectionNote.js";
import { gapFilterQuery, getPlotGaps, validGapFilters } from "./inspectorGaps.js";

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

// Tiny, database-free URL for uptime monitors / warm-up checks
app.get("/health", (req, res) => res.json({ ok: true }));

const requireAuth = (req, res, next) => {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ message: "Authentication required" });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (typeof payload !== "object" || !payload.id) {
      return res.status(401).json({ message: "Invalid or expired session" });
    }
    if (payload.role && payload.role !== "farmer") {
      return res.status(403).json({ message: "Farmer access required" });
    }
    req.userId = payload.id;
    next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired session" });
  }
};

const requireInspector = async (req, res, next) => {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ message: "Inspector authentication required" });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: "Invalid or expired inspector session" });
  }
  if (typeof payload !== "object" || !payload.id || payload.role !== "inspector") {
    return res.status(403).json({ message: "Inspector access required" });
  }

  try {
    const inspector = await Inspector.findById(payload.id).select("name email active").lean();
    if (!inspector || !inspector.active) {
      return res.status(401).json({ message: "Inspector account is inactive or no longer exists" });
    }
    req.inspector = inspector;
    next();
  } catch (error) {
    console.error("Inspector authentication failed:", error.message);
    res.status(500).json({ message: "Unable to verify inspector access" });
  }
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});
const uploadFarmerPhoto = (req, res, next) => {
  upload.single("farmerPhoto")(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      return res.status(status).json({
        message: status === 413 ? "Farmer photo must be 5 MB or smaller" : "Unable to process farmer photo",
      });
    }
    next(error);
  });
};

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

const uploadToCloudinary = (buffer, folder = "partner/firms", resourceType = "auto") =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: resourceType },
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

app.post("/users", uploadFarmerPhoto, async (req, res) => {
  try {
    if (typeof req.body.password !== "string" || req.body.password.length < 8) {
      return res.status(400).json({ message: "Password must be at least 8 characters" });
    }
    const farmerId = String(req.body.farmerId || "").trim();
    if (!farmerId) return res.status(400).json({ message: "Farmer ID is required" });
    if (farmerId.length > 100) return res.status(400).json({ message: "Farmer ID must be 100 characters or fewer" });
    if (req.file && !["image/jpeg", "image/png", "image/webp"].includes(req.file.mimetype)) {
      return res.status(400).json({ message: "Farmer photo must be a JPG, PNG, or WebP image" });
    }

    const parseAddress = (address) => {
      if (typeof address !== "string") return address;
      try {
        return JSON.parse(address);
      } catch {
        return null;
      }
    };
    const permanentAddress = parseAddress(req.body.permanentAddress);
    const presentAddress = parseAddress(req.body.presentAddress);
    if (!permanentAddress || !presentAddress) {
      return res.status(400).json({ message: "Enter valid permanent and present addresses" });
    }

    const hashedPassword = await bcrypt.hash(req.body.password, 10);
    let farmerPhoto;
    if (req.file) {
      const result = await uploadToCloudinary(req.file.buffer, "partner/farmers", "image");
      farmerPhoto = result.secure_url;
    }
    const user = await User.create({
      name: req.body.name,
      farmerId,
      farmerPhoto,
      groupName: req.body.groupName,
      fatherName: req.body.fatherName,
      motherName: req.body.motherName,
      permanentAddress,
      presentAddress,
      mobile: req.body.mobile,
      email: req.body.email,
      website: req.body.website,
      password: hashedPassword,
    });
    res.status(201).json({ id: user._id, name: user.name, email: user.email });
  } catch (error) {
    if (error.code === 11000 && (error.keyPattern?.farmerId || error.keyValue?.farmerId)) {
      return res.status(409).json({ message: "This Farmer ID is already registered" });
    }
    if (error.code === 11000 && (error.keyPattern?.email || error.keyValue?.email)) {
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
    const token = jwt.sign({ id: user._id, role: "farmer" }, process.env.JWT_SECRET, { expiresIn: "1d" });
    res.json({ token, user: { id: user._id, name: user.name, email: user.email } });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

const inspectorLoginFailures = new Map();
const INSPECTOR_LOGIN_LIMIT = 10;
const INSPECTOR_LOGIN_WINDOW_MS = 15 * 60 * 1000;
setInterval(() => {
  const now = Date.now();
  inspectorLoginFailures.forEach((attempts, ip) => {
    if (attempts.expiresAt <= now) inspectorLoginFailures.delete(ip);
  });
}, INSPECTOR_LOGIN_WINDOW_MS).unref();

app.post("/inspector/login", async (req, res) => {
  try {
    const now = Date.now();
    const attempts = inspectorLoginFailures.get(req.ip);
    if (attempts && attempts.expiresAt > now && attempts.count >= INSPECTOR_LOGIN_LIMIT) {
      res.setHeader("Retry-After", String(Math.ceil((attempts.expiresAt - now) / 1000)));
      return res.status(429).json({ message: "Too many sign-in attempts. Please wait before trying again." });
    }

    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = req.body?.password;
    if (!email || typeof password !== "string") {
      return res.status(401).json({ message: "Invalid inspector credentials" });
    }

    const inspector = await Inspector.findOne({ email }).select("+password");
    if (!inspector || !inspector.active || !(await bcrypt.compare(password, inspector.password))) {
      const current = attempts && attempts.expiresAt > now
        ? attempts
        : { count: 0, expiresAt: now + INSPECTOR_LOGIN_WINDOW_MS };
      current.count += 1;
      inspectorLoginFailures.set(req.ip, current);
      return res.status(401).json({ message: "Invalid inspector credentials" });
    }

    inspectorLoginFailures.delete(req.ip);
    const token = jwt.sign(
      { id: inspector._id, role: "inspector" },
      process.env.JWT_SECRET,
      { expiresIn: "8h" },
    );
    res.json({
      token,
      inspector: { id: inspector._id, name: inspector.name, email: inspector.email },
    });
  } catch (error) {
    console.error("Inspector login failed:", error.message);
    res.status(500).json({ message: "Unable to sign in as inspector" });
  }
});

app.get("/inspector/me", requireInspector, (req, res) => {
  res.json({
    inspector: {
      id: req.inspector._id,
      name: req.inspector.name,
      email: req.inspector.email,
    },
  });
});

app.get("/inspector/farmers", requireInspector, async (req, res) => {
  try {
    const gap = String(req.query.gap || "all");
    const search = String(req.query.farmerId || "").trim();
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    if (!validGapFilters.has(gap)) {
      return res.status(400).json({ message: "Choose a valid farmer gap filter." });
    }
    if (search.length > 100) {
      return res.status(400).json({ message: "Farmer ID search must be 100 characters or fewer." });
    }

    const farmerQuery = {};
    if (search) farmerQuery.farmerId = { $regex: escapeRegex(search), $options: "i" };
    if (gap !== "all") {
      farmerQuery._id = { $in: await Firm.find(gapFilterQuery(gap)).distinct("user") };
    }

    const [total, farmers] = await Promise.all([
      User.countDocuments(farmerQuery),
      User.find(farmerQuery)
        .select("name farmerId farmerPhoto groupName mobile email presentAddress createdAt")
        .sort({ farmerId: 1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    const farmerIds = farmers.map((farmer) => farmer._id);
    const plots = farmerIds.length
      ? await Firm.find({ user: { $in: farmerIds } })
          .select("user soilNutrients phTest soilSalinity agrochemicals")
          .lean()
      : [];
    const stats = new Map(farmers.map((farmer) => [
      String(farmer._id),
      { plotCount: 0, gapCounts: { "missing-soil-test": 0, "phi-review": 0 } },
    ]));
    plots.forEach((plot) => {
      const summary = stats.get(String(plot.user));
      if (!summary) return;
      summary.plotCount += 1;
      getPlotGaps(plot).forEach(({ code }) => {
        summary.gapCounts[code] += 1;
      });
    });

    res.json({
      farmers: farmers.map((farmer) => ({
        ...farmer,
        ...stats.get(String(farmer._id)),
      })),
      page,
      limit,
      total,
    });
  } catch (error) {
    console.error("Inspector farmer search failed:", error.message);
    res.status(500).json({ message: "Unable to search farmer records" });
  }
});

app.get("/inspector/farmers/:farmerRecordId/plots", requireInspector, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.farmerRecordId)) {
      return res.status(400).json({ message: "Invalid farmer record ID." });
    }
    const farmer = await User.findById(req.params.farmerRecordId)
      .select("name farmerId farmerPhoto groupName fatherName motherName mobile email website permanentAddress presentAddress createdAt")
      .lean();
    if (!farmer) return res.status(404).json({ message: "Farmer record not found." });
    const plots = await Firm.find({ user: farmer._id }).sort({ plotNumber: 1, createdAt: 1 }).lean();
    res.json({
      farmer,
      plots: plots.map((plot) => {
        const gaps = getPlotGaps(plot);
        delete plot.user;
        delete plot.__v;
        return { ...plot, gaps };
      }),
    });
  } catch (error) {
    console.error("Inspector farmer details failed:", error.message);
    res.status(500).json({ message: "Unable to load farmer records" });
  }
});

app.get("/inspector/plots/:plotId/notes", requireInspector, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.plotId)) {
      return res.status(400).json({ message: "Invalid plot ID." });
    }
    const plot = await Firm.findById(req.params.plotId).select("_id").lean();
    if (!plot) return res.status(404).json({ message: "Plot not found." });

    const notes = await InspectionNote.find({ plot: plot._id })
      .populate("inspector", "name email")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ notes });
  } catch (error) {
    console.error("Inspector notes could not be loaded:", error.message);
    res.status(500).json({ message: "Unable to load inspection notes" });
  }
});

app.post("/inspector/plots/:plotId/notes", requireInspector, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.plotId)) {
      return res.status(400).json({ message: "Invalid plot ID." });
    }
    const noteText = typeof req.body?.note === "string" ? req.body.note.trim() : "";
    if (!noteText) return res.status(400).json({ message: "Inspection note is required." });
    if (noteText.length > 5000) {
      return res.status(400).json({ message: "Inspection notes must be 5,000 characters or fewer." });
    }

    const plot = await Firm.findById(req.params.plotId).select("_id user").lean();
    if (!plot) return res.status(404).json({ message: "Plot not found." });
    const note = await InspectionNote.create({
      farmer: plot.user,
      plot: plot._id,
      inspector: req.inspector._id,
      note: noteText,
    });
    await note.populate("inspector", "name email");
    res.status(201).json({ note });
  } catch (error) {
    console.error("Inspector note could not be saved:", error.message);
    res.status(500).json({ message: "Unable to save inspection note" });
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
    await renderEnglishFirmPdf(doc, { firm: firm.toObject(), user: user ? user.toObject() : null });
    doc.end();
    await finished;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="plot-${firm.plotNumber || firm._id}-english.pdf"`);
    res.send(Buffer.concat(chunks));
  } catch (err) {
    console.error("English PDF failed:", err.message);
    res.status(500).send("Unable to create the English PDF.");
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

// ---- mass balance: kg labelled for a crop must never exceed kg harvested (Harvest Management card) ----
const cropKey = (name) => String(name || "").trim().toLowerCase();
const toKg = (value) => Number(String(value ?? "").replace(/[^\d.]/g, "")) || 0;
const round2 = (value) => Math.round(value * 100) / 100;

const cropBalances = async (firm) => {
  const harvested = new Map(); // key -> { crop, harvestedKg }
  (firm.harvestMgmt?.crops || []).forEach((row) => {
    const key = cropKey(row?.crop);
    if (!key) return;
    const entry = harvested.get(key) || { crop: String(row.crop).trim(), harvestedKg: 0 };
    entry.harvestedKg += toKg(row.yieldKg);
    harvested.set(key, entry);
  });
  // cancelled labels free their kg again; active and recalled labels stay counted
  const labels = await Shipment.find({ firm: firm._id, status: { $ne: "cancelled" } }).select("crop quantityKg").lean();
  const labelled = new Map();
  labels.forEach((label) => labelled.set(cropKey(label.crop), (labelled.get(cropKey(label.crop)) || 0) + label.quantityKg));
  return [...harvested.entries()].map(([key, entry]) => ({
    crop: entry.crop,
    harvestedKg: round2(entry.harvestedKg),
    labelledKg: round2(labelled.get(key) || 0),
    availableKg: round2(Math.max(0, entry.harvestedKg - (labelled.get(key) || 0))),
  }));
};

app.get("/firms/:id/balance", requireAuth, async (req, res) => {
  try {
    const firm = await Firm.findOne({ _id: req.params.id, user: req.userId });
    if (!firm) return res.status(404).json({ message: "Plot not found." });
    res.json(await cropBalances(firm));
  } catch (error) {
    res.status(error.name === "CastError" ? 400 : 500).json({ message: "Unable to load the harvest balance." });
  }
});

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

    const balance = (await cropBalances(firm)).find((item) => cropKey(item.crop) === cropKey(cropName));
    if (!balance || balance.harvestedKg <= 0) {
      return res.status(400).json({
        code: "NO_HARVEST_RECORD",
        message: `No harvest yield is recorded for "${cropName}" in this plot. Add the yield (kg) in the Harvest Management card first.`,
      });
    }
    if (quantityKg > balance.availableKg + 1e-9) {
      return res.status(400).json({
        code: "OVER_HARVEST",
        message: `Only ${balance.availableKg} kg of "${cropName}" is left to label (harvested ${balance.harvestedKg} kg, already labelled ${balance.labelledKg} kg).`,
        ...balance,
      });
    }

    const plot = firm.toObject();
    ["user", "__v"].forEach((key) => delete plot[key]);

    const producer = {
      name: user.name,
      farmerId: user.farmerId,
      farmerPhoto: user.farmerPhoto,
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
      .select("code plotNumber crop quantityKg harvestDate producer createdAt status statusReason statusAt")
      .lean();
    res.json(shipments);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Cancel (made by mistake) or recall (safety problem) a label. One-way: it can't be switched back on.
app.post("/shipments/:code/status", requireAuth, async (req, res) => {
  try {
    const { status } = req.body || {};
    const reason = String(req.body?.reason || "").trim();
    if (!["cancelled", "recalled"].includes(status)) return res.status(400).json({ message: "Choose cancel or recall." });
    if (reason.length < 3 || reason.length > 300) {
      return res.status(400).json({ message: "Write a reason (3 to 300 characters)." });
    }
    const code = String(req.params.code || "").toUpperCase();
    const shipment = await Shipment.findOne({ code, user: req.userId });
    if (!shipment) return res.status(404).json({ message: "Label not found." });
    if (shipment.status !== "active") {
      return res.status(409).json({ message: `This label is already ${shipment.status}.` });
    }
    shipment.status = status;
    shipment.statusReason = reason;
    shipment.statusAt = new Date();
    shipment.statusBy = req.userId;
    await shipment.save();
    res.json({ code: shipment.code, status: shipment.status, statusReason: shipment.statusReason, statusAt: shipment.statusAt });
  } catch (error) {
    res.status(500).json({ message: "Unable to update the label." });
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
    const shipment = await Shipment.findOne({ code }).select("-firm -__v").lean();
    if (!shipment) return res.status(404).json({ message: "Label not found." });
    if (shipment.status !== "cancelled") {
      const producer = await User.findById(shipment.user).select("farmerId farmerPhoto").lean();
      shipment.producer = {
        ...shipment.producer,
        farmerId: shipment.producer?.farmerId || producer?.farmerId,
        farmerPhoto: shipment.producer?.farmerPhoto || producer?.farmerPhoto,
      };
    }
    ["_id", "user", "firm", "statusBy", "__v"].forEach((key) => delete shipment[key]);
    if (shipment.status === "cancelled") {
      // An invalid label shows only the notice, never the plot data
      return res.json({ code: shipment.code, status: "cancelled", statusReason: shipment.statusReason, statusAt: shipment.statusAt });
    }
    if (shipment.plot) ["user", "__v"].forEach((key) => delete shipment.plot[key]);
    shipment.status = shipment.status || "active"; // labels made before recall existed
    shipment.safety = computeSafety(shipment.plot, shipment.crop, shipment.harvestDate);
    res.json(shipment);
  } catch (error) {
    res.status(500).json({ message: "Unable to load this label." });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});