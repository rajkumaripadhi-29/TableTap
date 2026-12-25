import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import connectDB from "./config/db.js";
import User from "./models/User.js";
import MenuItem from "./models/MenuItem.js";
import RestaurantTable from "./models/RestaurantTable.js";

await connectDB();

const demoUsers = [
  { name: "TableTap Admin", email: "admin@tabletap.com", password: "Admin123!", role: "admin" },
  { name: "Kitchen Staff", email: "kitchen@tabletap.com", password: "Kitchen123!", role: "kitchen" },
  { name: "Floor Waiter", email: "waiter@tabletap.com", password: "Waiter123!", role: "waiter" },
  { name: "Cash Counter", email: "cashier@tabletap.com", password: "Cashier123!", role: "cashier" }
];

for (const u of demoUsers) {
  const exists = await User.findOne({ email: u.email });
  if (!exists) await User.create({ ...u, password: await bcrypt.hash(u.password, 10) });
}

const sampleMenu = [
  { name: "Paneer Tikka", description: "Char-grilled paneer with spices", price: 220, category: "Starters" },
  { name: "Veg Spring Rolls", description: "Crispy vegetable rolls", price: 160, category: "Starters" },
  { name: "Veg Biryani", description: "Fragrant rice with vegetables and spices", price: 240, category: "Main Course" },
  { name: "Butter Naan", description: "Soft naan finished with butter", price: 45, category: "Main Course" },
  { name: "Chocolate Brownie", description: "Warm chocolate brownie", price: 130, category: "Desserts" },
  { name: "Fresh Lime Soda", description: "Fresh lime with soda", price: 90, category: "Beverages" }
];

if (await MenuItem.countDocuments() === 0) await MenuItem.insertMany(sampleMenu);
for (let i = 1; i <= 10; i++) {
  const tableNumber = String(i).padStart(2, "0");
  if (!(await RestaurantTable.findOne({ tableNumber }))) await RestaurantTable.create({ tableNumber });
}

console.log("Seed complete. Demo users, sample menu and tables 01–10 are ready.");
await mongoose.disconnect();
