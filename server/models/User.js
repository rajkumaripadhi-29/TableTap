import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  role: { type: String, enum: ["admin", "kitchen", "waiter", "cashier"], required: true },
  resetOtpHash: { type: String, default: null, select: false },
  resetOtpExpiresAt: { type: Date, default: null, select: false },
  resetOtpAttempts: { type: Number, default: 0, select: false },
  resetOtpLastSentAt: { type: Date, default: null, select: false },
  resetTokenHash: { type: String, default: null, select: false },
  resetTokenExpiresAt: { type: Date, default: null, select: false }
}, { timestamps: true });

export default mongoose.model("User", userSchema);
