import { Router } from "express";
import MenuItem from "../models/MenuItem.js";
import { protect, allowRoles } from "../middleware/auth.js";

const router = Router();

router.get("/", async (_req, res) => {
  const items = await MenuItem.find({ available: true }).sort({ category: 1, name: 1 });
  res.json(items);
});

router.get("/all", protect, allowRoles("admin"), async (_req, res) => {
  res.json(await MenuItem.find().sort({ category: 1, name: 1 }));
});

router.post("/", protect, allowRoles("admin"), async (req, res) => {
  const { name, description, price, category, image, available } = req.body;
  if (!name || !Number.isFinite(Number(price)) || Number(price) < 0) {
    return res.status(400).json({ message: "A name and valid non-negative price are required" });
  }
  const item = await MenuItem.create({ name, description, price: Number(price), category, image, available });
  res.status(201).json(item);
});

router.put("/:id", protect, allowRoles("admin"), async (req, res) => {
  const item = await MenuItem.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!item) return res.status(404).json({ message: "Menu item not found" });
  res.json(item);
});

router.delete("/:id", protect, allowRoles("admin"), async (req, res) => {
  const item = await MenuItem.findByIdAndDelete(req.params.id);
  if (!item) return res.status(404).json({ message: "Menu item not found" });
  res.json({ message: "Menu item deleted" });
});

export default router;
