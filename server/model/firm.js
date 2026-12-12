import mongoose from "mongoose";

const firmSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    firmLayout: { type: String }, // file path/URL
    firmLineNumber: { type: String, required: true },
    firmMouza: { type: String, required: true },
    firmBoundary: {
      east: { type: String },
      west: { type: String },
      north: { type: String },
      south: { type: String },
    },
    union: { type: String, required: true },
    upzilla: { type: String, required: true },
    district: { type: String, required: true },
    nearbyHazardous: { type: String, enum: ["Yes", "No"], required: true },
    fmpOrIcs: { type: String, enum: ["Yes", "No"], required: true },
    firmEstablishmentYear: { type: Number, required: true },
    firmOwnership: { type: String, enum: ["Self", "Lease", "Contract"], required: true },
    landAreaDecimals: { type: Number, required: true },
    soilType: { type: String, enum: ["Bele", "Do Ash", "Etel", "Bele Do Ash"], required: true },
    productionType: { type: String, enum: ["One crop", "Two crops", "Three crops", "Four crops"], required: true },
    cropsProduced: { type: String, required: true },
    numberOfTreesOrGardens: { type: Number, required: true },
    nearbyFirmsDescription: { type: String },
  },
  { timestamps: true }
);

const Firm = mongoose.model("Firm", firmSchema);
export default Firm;
