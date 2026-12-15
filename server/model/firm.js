import mongoose from "mongoose";

const soilTestSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ["Yes", "No"], default: "No" },
    testDate: { type: String },
    testedBy: { type: String },
    testingFee: { type: Number },
    otherMeasures: { type: String },
  },
  { _id: false }
);

const firmSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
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
    nearbyFirmsDescription: { type: String },
    nearbyHazardous: { type: String, enum: ["Yes", "No"], required: true },
    fmpOrIcs: { type: String, enum: ["Yes", "No"], required: true },
    firmEstablishmentYear: { type: Number, required: true },
    firmOwnership: { type: String, enum: ["Self", "Lease", "Contract"], required: true },
    landAreaDecimals: { type: Number, required: true },
    soilType: { type: String, enum: ["Bele", "Do Ash", "Etel", "Bele Do Ash"], required: true },
    productionType: { type: String, enum: ["One crop", "Two crops", "Three crops", "Four crops"], required: true },
    cropsProduced: { type: String, required: true },
    numberOfTreesOrGardens: { type: Number, required: true },
    // Card 2: Soil Testing
    soilNutrients: { type: soilTestSchema, default: () => ({}) },
    phTest: { type: soilTestSchema, default: () => ({}) },
    soilSalinity: { type: soilTestSchema, default: () => ({}) },
    // Card 3: Plantation & Sowing
    purchasedSeedQty: { type: String },
    sellerName: { type: String },
    sellerAddress: { type: String },
    price: { type: Number },
    varietyName: { type: String },
    germinationRate: { type: String },
    purityRate: { type: String },
    healthyStatus: { type: String, enum: ["Yes", "No"] },
    sowerName: { type: String },
    sowingDate: { type: String },
    sowingDistance: { type: String },
    seedNeededPerDecimal: { type: String },
    suggestorName: { type: String },
  },
  { timestamps: true }
);

const Firm = mongoose.model("Firm", firmSchema);
export default Firm;
