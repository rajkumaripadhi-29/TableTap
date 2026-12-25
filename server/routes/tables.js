import { Router } from "express";
import RestaurantTable from "../models/RestaurantTable.js";
import { protect, allowRoles } from "../middleware/auth.js";

const router = Router();

router.get("/", protect, allowRoles("admin"), async (_req, res) => {
  res.json(await RestaurantTable.find().sort({ tableNumber: 1 }));
});

router.get("/:tableNumber/public", async (req, res) => {
  const table = await RestaurantTable.findOne({ tableNumber: req.params.tableNumber, isActive: true });
  if (!table) return res.status(404).json({ message: "This table is not available" });
  res.json({ tableNumber: table.tableNumber });
});

router.post("/", protect, allowRoles("admin"), async (req, res) => {
  const tableNumber = String(req.body.tableNumber || "").trim();
  if (!tableNumber) return res.status(400).json({ message: "Table number is required" });
  try {
    const table = await RestaurantTable.create({ tableNumber });
    res.status(201).json(table);
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "Table already exists" });
    throw error;
  }
});

router.patch("/:id", protect, allowRoles("admin"), async (req, res) => {
  const table = await RestaurantTable.findByIdAndUpdate(req.params.id, { isActive: Boolean(req.body.isActive) }, { new: true });
  if (!table) return res.status(404).json({ message: "Table not found" });
  res.json(table);
});

router.delete("/:id", protect, allowRoles("admin"), async (req, res) => {
  const table = await RestaurantTable.findByIdAndDelete(req.params.id);
  if (!table) return res.status(404).json({ message: "Table not found" });
  res.json({ message: "Table deleted" });
});

export default router;
