import mongoose from "mongoose";

const pfsSchema = new mongoose.Schema(
  {
    // Define your fields here
    field1: { type: String, required: true },
    field2: { type: Number },
    field3: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
    collection: "pfs", // Explicitly set collection name
  },
);

const PFS = mongoose.model("PFS", pfsSchema);
export default PFS;
