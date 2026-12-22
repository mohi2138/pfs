import mongoose from "mongoose";

const inspectorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const Inspector = mongoose.model("Inspector", inspectorSchema);
export default Inspector;
