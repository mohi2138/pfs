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
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
fs.mkdirSync(path.join(__dirname, "uploads"), { recursive: true });

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, "uploads")),
  filename: (req, file, cb) => cb(null, Date.now() + "-" + file.originalname),
});
const upload = multer({ storage });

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
    if (!deleted) {
      return res.status(404).json({ message: "Record not found" });
    }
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
    if (!isMatch)
      return res.status(401).json({ message: "Invalid credentials" });

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
      expiresIn: "1d",
    });
    res.json({ token, user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post("/firms", upload.single("firmLayout"), async (req, res) => {
  try {
    const data = { ...req.body };
    if (req.file) data.firmLayout = "/uploads/" + req.file.filename;
    // parse firmBoundary if sent as JSON string
    if (typeof data.firmBoundary === "string") {
      try {
        data.firmBoundary = JSON.parse(data.firmBoundary);
      } catch (e) {}
    }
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

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
