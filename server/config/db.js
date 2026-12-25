
import mongoose from "mongoose";

export default async function connectDB() {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is missing in server/.env");
  }

  mongoose.connection.on("error", (error) => {
    console.error("MongoDB connection error:", error.message);
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("MongoDB disconnected. Mongoose will attempt to reconnect.");
  });

  await mongoose.connect(process.env.MONGO_URI, {
    autoSelectFamily: false,
    serverSelectionTimeoutMS: 15000,
    connectTimeoutMS: 15000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10
  });

  console.log("MongoDB Connected Successfully!");
}
