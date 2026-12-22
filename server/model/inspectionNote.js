import mongoose from "mongoose";

const inspectionNoteSchema = new mongoose.Schema(
  {
    farmer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    plot: { type: mongoose.Schema.Types.ObjectId, ref: "Firm", required: true, index: true },
    inspector: { type: mongoose.Schema.Types.ObjectId, ref: "Inspector", required: true },
    note: { type: String, required: true, trim: true, maxlength: 5000 },
  },
  { timestamps: true }
);

inspectionNoteSchema.index({ plot: 1, createdAt: -1 });

const InspectionNote = mongoose.model("InspectionNote", inspectionNoteSchema);
export default InspectionNote;
