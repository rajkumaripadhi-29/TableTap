import { Router } from "express";
import Order from "../models/Order.js";
import MenuItem from "../models/MenuItem.js";
import RestaurantTable from "../models/RestaurantTable.js";
import { protect, allowRoles } from "../middleware/auth.js";

const router = Router();

router.post("/", async (req, res) => {
  const tableNumber = String(req.body.tableNumber || "").trim();
  const requested = Array.isArray(req.body.items) ? req.body.items : [];
  if (!tableNumber || requested.length === 0) return res.status(400).json({ message: "Table and at least one item are required" });

  const table = await RestaurantTable.findOne({ tableNumber, isActive: true });
  if (!table) return res.status(404).json({ message: "Table not found or inactive" });

  const ids = requested.map(i => i.menuItemId);
  const menuItems = await MenuItem.find({ _id: { $in: ids }, available: true });
  const itemMap = new Map(menuItems.map(i => [String(i._id), i]));
  const items = [];
  for (const row of requested) {
    const menu = itemMap.get(String(row.menuItemId));
    const quantity = Math.floor(Number(row.quantity));
    if (!menu || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      return res.status(400).json({ message: "One or more cart items are invalid or unavailable" });
    }
    items.push({ menuItem: menu._id, name: menu.name, price: menu.price, quantity });
  }
  const totalAmount = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const orderNumber = `TT-${Date.now().toString().slice(-8)}-${Math.floor(Math.random() * 90 + 10)}`;
  const order = await Order.create({ orderNumber, tableNumber, items, totalAmount, notes: String(req.body.notes || "").slice(0, 500) });
  res.status(201).json(order);
});

router.get("/track/:orderNumber", async (req, res) => {
  const order = await Order.findOne({ orderNumber: req.params.orderNumber }).select("orderNumber tableNumber items totalAmount orderStatus paymentStatus createdAt");
  if (!order) return res.status(404).json({ message: "Order not found" });
  res.json(order);
});

router.get("/", protect, allowRoles("admin", "kitchen", "waiter", "cashier"), async (req, res) => {
  const filter = {};
  if (req.user.role === "kitchen") filter.orderStatus = { $in: ["Placed", "Preparing"] };
  if (req.user.role === "waiter") filter.orderStatus = "Ready";
  if (req.user.role === "cashier") filter.orderStatus = "Delivered";
  const orders = await Order.find(filter).sort({ createdAt: 1 });
  res.json(orders);
});

router.delete("/history", protect, allowRoles("admin"), async (_req, res) => {
  const result = await Order.deleteMany({ paymentStatus: "Paid" });
  res.json({ deletedCount: result.deletedCount, message: `Deleted ${result.deletedCount} paid order(s)` });
});

router.patch("/:id/status", protect, allowRoles("admin", "kitchen", "waiter"), async (req, res) => {
  const { orderStatus } = req.body;
  const allowed = {
    kitchen: ["Preparing", "Ready"],
    waiter: ["Delivered"],
    admin: ["Placed", "Preparing", "Ready", "Delivered"]
  };
  if (!allowed[req.user.role]?.includes(orderStatus)) return res.status(403).json({ message: "This role cannot set that status" });
  const order = await Order.findById(req.params.id);
  if (!order) return res.status(404).json({ message: "Order not found" });
  const transitions = {
    Placed: ["Preparing"],
    Preparing: ["Ready"],
    Ready: ["Delivered"],
    Delivered: []
  };
  if (req.user.role !== "admin" && !transitions[order.orderStatus].includes(orderStatus)) {
    return res.status(400).json({ message: `Cannot move order from ${order.orderStatus} to ${orderStatus}` });
  }
  order.orderStatus = orderStatus;
  await order.save();
  res.json(order);
});

router.patch("/:id/payment", protect, allowRoles("admin", "cashier"), async (req, res) => {
  const { paymentStatus, paymentMethod } = req.body;
  if (paymentStatus !== "Paid") return res.status(400).json({ message: "Payment can only be marked Paid here" });
  if (!["Cash", "UPI", "Card"].includes(paymentMethod)) return res.status(400).json({ message: "Select Cash, UPI or Card" });
  const order = await Order.findByIdAndUpdate(req.params.id, { paymentStatus: "Paid", paymentMethod }, { new: true });
  if (!order) return res.status(404).json({ message: "Order not found" });
  res.json(order);
});

export default router;
