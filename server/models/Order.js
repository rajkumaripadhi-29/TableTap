import mongoose from "mongoose";

const orderSchema = new mongoose.Schema({
  orderNumber: { type: String, required: true, unique: true },
  tableNumber: { type: String, required: true, index: true },
  items: [{
    menuItem: { type: mongoose.Schema.Types.ObjectId, ref: "MenuItem" },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 }
  }],
  totalAmount: { type: Number, required: true, min: 0 },
  orderStatus: {
    type: String,
    enum: ["Placed", "Preparing", "Ready", "Delivered"],
    default: "Placed",
    index: true
  },
  paymentStatus: { type: String, enum: ["Unpaid", "Paid"], default: "Unpaid", index: true },
  paymentMethod: { type: String, enum: ["Cash", "UPI", "Card", ""], default: "" },
  notes: { type: String, default: "" }
}, { timestamps: true });

export default mongoose.model("Order", orderSchema);
