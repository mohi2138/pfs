import mongoose from "mongoose";

const addressSchema = new mongoose.Schema(
  {
    village: { type: String, required: true },
    postOffice: { type: String, required: true },
    upzilla: { type: String, required: true },
    district: { type: String, required: true },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    farmerId: { type: String, unique: true, sparse: true, trim: true },
    farmerPhoto: { type: String, trim: true },
    groupName: { type: String, required: true },
    fatherName: { type: String, required: true },
    motherName: { type: String, required: true },
    permanentAddress: { type: addressSchema, required: true },
    presentAddress: { type: addressSchema, required: true },
    mobile: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    website: { type: String },
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
  },
  { timestamps: true }
);

const User = mongoose.model("User", userSchema);
export default User;
