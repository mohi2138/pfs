import mongoose from "mongoose";

// One shipment = one printed QR label (a produce package leaving a plot).
// The plot data is copied (frozen) at the moment the label is created, so a printed label
// keeps showing what was true on the harvest day even if the plot is edited later.
const shipmentSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, index: true }, // e.g. PRT-8K3F9QXM
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    firm: { type: mongoose.Schema.Types.ObjectId, ref: "Firm", required: true },
    plotNumber: { type: Number },
    crop: { type: String, required: true },
    quantityKg: { type: Number, required: true, min: 0 },
    harvestDate: { type: String, required: true }, // YYYY-MM-DD
    // active = valid label; cancelled = made by mistake (quantity is freed again);
    // recalled = safety problem (quantity stays counted, scan page shows a red warning)
    status: { type: String, enum: ["active", "cancelled", "recalled"], default: "active", index: true },
    statusReason: { type: String },
    statusAt: { type: Date },
    statusBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    producer: {
      name: String,
      farmerId: String,
      farmerPhoto: String,
      groupName: String,
      address: String,
      mobile: String,
    },
    plot: { type: mongoose.Schema.Types.Mixed }, // snapshot of all 19 cards
  },
  { timestamps: true }
);

shipmentSchema.index({ user: 1, createdAt: -1 });

const Shipment = mongoose.model("Shipment", shipmentSchema);
export default Shipment;
