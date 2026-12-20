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
    // Plot 1, Plot 2 ... numbered per user (assigned by the server, never by the client)
    plotNumber: { type: Number, min: 1 },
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
    purchaseDate: { type: String },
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
    // Card 2's additional risk info and required flexible records for Cards 4-19.
    soilMore: { type: mongoose.Schema.Types.Mixed },
    gmo: { type: mongoose.Schema.Types.Mixed, required: true },
    fertilizer: { type: mongoose.Schema.Types.Mixed, required: true },
    irrigation: { type: mongoose.Schema.Types.Mixed, required: true },
    agrochemicals: { type: mongoose.Schema.Types.Mixed, required: true },
    intercultural: { type: mongoose.Schema.Types.Mixed, required: true },
    harvestStorage: { type: mongoose.Schema.Types.Mixed, required: true },
    workerHealth: { type: mongoose.Schema.Types.Mixed, required: true },
    traceability: { type: mongoose.Schema.Types.Mixed, required: true },
    training: { type: mongoose.Schema.Types.Mixed, required: true },
    otherFarmInfo: { type: mongoose.Schema.Types.Mixed, required: true },
    harvestMgmt: { type: mongoose.Schema.Types.Mixed, required: true },
    otherRisk: { type: mongoose.Schema.Types.Mixed, required: true },
    previousYears: { type: mongoose.Schema.Types.Mixed, required: true },
    inputStock: { type: mongoose.Schema.Types.Mixed, required: true },
    farmInspection: { type: mongoose.Schema.Types.Mixed, required: true },
    otherInfo: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

// One plot number per user. Partial index so older records without a number don't clash.
firmSchema.index(
  { user: 1, plotNumber: 1 },
  { unique: true, partialFilterExpression: { plotNumber: { $type: "number" } } }
);

const Firm = mongoose.model("Firm", firmSchema);
export default Firm;
