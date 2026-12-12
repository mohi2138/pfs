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
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { v2 as cloudinary } from "cloudinary";
import PDFDocument from "pdfkit";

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
app.use(express.json());

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const uploadToCloudinary = (buffer) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: "partner/firms", resource_type: "auto" },
      (error, result) => (error ? reject(error) : resolve(result)),
    );
    stream.end(buffer);
  });

await connectDB();

app.post("/users", async (req, res) => {
  try {
    const hashedPassword = await bcrypt.hash(req.body.password, 10);
    const user = await User.create({ ...req.body, password: hashedPassword });
    res.status(201).json(user);
  } catch (error) {
    res.status(500).json({ message: error.message });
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
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ message: "Invalid credentials" });
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ message: "Invalid credentials" });
    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "1d" });
    res.json({ token, user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post("/firms", upload.single("firmLayout"), async (req, res) => {
  try {
    const data = { ...req.body };
    if (req.file) {
      const result = await uploadToCloudinary(req.file.buffer);
      data.firmLayout = result.secure_url;
    }
    ["firmBoundary", "soilNutrients", "phTest", "soilSalinity"].forEach((k) => {
      if (typeof data[k] === "string") {
        try { data[k] = JSON.parse(data[k]); } catch (e) {}
      }
    });
    const firm = await Firm.create(data);
    res.status(201).json(firm);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.get("/firms", async (req, res) => {
  try {
    const firms = await Firm.find().sort({ createdAt: -1 });
    res.json(firms);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.get("/firms/:id", async (req, res) => {
  try {
    const firm = await Firm.findById(req.params.id);
    if (!firm) return res.status(404).json({ message: "Not found" });
    res.json(firm);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.get("/firms/:id/pdf", async (req, res) => {
  try {
    const firm = await Firm.findById(req.params.id);
    if (!firm) return res.status(404).send("Not found");

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="firm-${firm._id}.pdf"`);

    const doc = new PDFDocument({ margin: 40, size: "A4" });
    doc.pipe(res);

    doc.fontSize(20).fillColor("#1f2a6b").text("Firm Record", { align: "center" });
    doc.moveDown(0.5);
    doc.fontSize(10).fillColor("#8a8170").text(`Generated: ${new Date().toLocaleString()}`, { align: "center" });
    doc.moveDown();

    const PAGE_BOTTOM = 760;
    const col1X = 40;
    const col2X = 220;
    const col1W = 170;
    const col2W = 340;
    const rowH = 16;

    const drawTable = (title, rows) => {
      const filtered = rows.filter(([, v]) => v !== undefined && v !== null && v !== "");
      if (filtered.length === 0) return;

      if (doc.y > 700) doc.addPage();

      doc.fontSize(14).fillColor("#1f2a6b").text(title, { underline: true });
      doc.moveDown(0.4);

      doc.rect(col1X, doc.y, col1W + col2W, rowH).fillAndStroke("#1f2a6b", "#1f2a6b");
      doc.fillColor("#fff").fontSize(10).font("Helvetica-Bold");
      doc.text("Field", col1X + 6, doc.y - rowH + 4, { width: col1W - 12 });
      doc.text("Value", col2X + 6, doc.y - rowH + 4, { width: col2W - 12 });
      doc.moveDown(0.2);

      let y = doc.y;
      filtered.forEach(([k, v], i) => {
        if (y + rowH > PAGE_BOTTOM) {
          doc.addPage();
          y = 50;
          doc.rect(col1X, y, col1W + col2W, rowH).fillAndStroke("#1f2a6b", "#1f2a6b");
          doc.fillColor("#fff").fontSize(10).font("Helvetica-Bold");
          doc.text("Field", col1X + 6, y + 4, { width: col1W - 12 });
          doc.text("Value", col2X + 6, y + 4, { width: col2W - 12 });
          y += rowH;
        }
        const bg = i % 2 === 0 ? "#f7f3e8" : "#ffffff";
        doc.rect(col1X, y, col1W + col2W, rowH).fillAndStroke(bg, "#d8ccb0");
        doc.fillColor("#1f2a6b").font("Helvetica-Bold").fontSize(9);
        doc.text(String(k), col1X + 6, y + 3, { width: col1W - 12 });
        doc.fillColor("#000").font("Helvetica").fontSize(9);
        doc.text(String(v), col2X + 6, y + 3, { width: col2W - 12 });
        y += rowH;
      });
      doc.y = y + 8;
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

    doc.end();
  } catch (err) {
    res.status(500).send(err.message);
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});