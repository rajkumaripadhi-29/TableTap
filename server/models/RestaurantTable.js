import mongoose from "mongoose";

const tableSchema = new mongoose.Schema({
  tableNumber: { type: String, required: true, unique: true, trim: true },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

export default mongoose.model("RestaurantTable", tableSchema);
