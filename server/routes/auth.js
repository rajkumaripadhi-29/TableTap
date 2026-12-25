import { Router } from "express";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { sendOtpEmail } from "../utils/mailer.js";

const router = Router();

const OTP_TTL_MS = 10 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_REGEX = /^\d{6}$/;
const RESET_FIELDS = "+resetOtpHash +resetOtpExpiresAt +resetOtpAttempts +resetOtpLastSentAt +resetTokenHash +resetTokenExpiresAt";

const rateLimitBuckets = new Map();

function createRateLimiter({ windowMs, max, keyPrefix, message }) {
  return (req, res, next) => {
    const now = Date.now();
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const key = `${keyPrefix}:${ip}`;
    const entry = rateLimitBuckets.get(key);

    if (!entry || now > entry.resetAt) {
      rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (entry.count >= max) {
      return res.status(429).json({ message });
    }

    entry.count += 1;
    return next();
  };
}

const forgotPasswordLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: "forgot",
  message: "Too many OTP requests. Please wait a few minutes and try again."
});

const verifyOtpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  keyPrefix: "verify",
  message: "Too many verification attempts. Please wait a few minutes and try again."
});

const resetPasswordLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: "reset",
  message: "Too many password reset requests. Please wait a few minutes and try again."
});

function hashSecret(value) {
  return crypto.createHash("sha256").update(String(value || "")).digest("hex");
}

function hashesMatch(storedHex, candidateHex) {
  if (!storedHex || !candidateHex || storedHex.length !== candidateHex.length) return false;
  return crypto.timingSafeEqual(Buffer.from(storedHex, "hex"), Buffer.from(candidateHex, "hex"));
}

function clearOtpFields(user) {
  user.resetOtpHash = null;
  user.resetOtpExpiresAt = null;
  user.resetOtpAttempts = 0;
}

function clearAllResetFields(user) {
  clearOtpFields(user);
  user.resetOtpLastSentAt = null;
  user.resetTokenHash = null;
  user.resetTokenExpiresAt = null;
}

router.post("/login", async (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  const password = String(req.body.password || "");
  const user = await User.findOne({ email });
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ message: "Incorrect email or password" });
  }
  const token = jwt.sign({ id: user._id, name: user.name, role: user.role }, process.env.JWT_SECRET, { expiresIn: "12h" });
  res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
});

router.get("/me", protect, async (req, res) => {
  const user = await User.findById(req.user.id).select("-password");
  if (!user) return res.status(404).json({ message: "User not found" });
  res.json(user);
});

router.post("/staff", protect, allowRoles("admin"), async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || !password || !["kitchen", "waiter", "cashier"].includes(role)) {
    return res.status(400).json({ message: "Name, email, password and a valid staff role are required" });
  }
  if (password.length < 8) return res.status(400).json({ message: "Password must be at least 8 characters" });
  if (await User.findOne({ email: email.toLowerCase() })) return res.status(409).json({ message: "Email already exists" });
  const user = await User.create({ name, email, password: await bcrypt.hash(password, 10), role });
  res.status(201).json({ id: user._id, name: user.name, email: user.email, role: user.role });
});

router.get("/staff", protect, allowRoles("admin"), async (_req, res) => {
  const users = await User.find({ role: { $ne: "admin" } }).select("name email role createdAt").sort({ createdAt: -1 });
  res.json(users);
});

router.put("/staff/:id", protect, allowRoles("admin"), async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user || user.role === "admin") return res.status(404).json({ message: "Staff account not found" });

  const name = req.body.name !== undefined ? String(req.body.name).trim() : user.name;
  const email = req.body.email !== undefined ? String(req.body.email).toLowerCase().trim() : user.email;
  const role = req.body.role !== undefined ? String(req.body.role) : user.role;
  const password = req.body.password !== undefined ? String(req.body.password) : "";

  if (!name || !email || !["kitchen", "waiter", "cashier"].includes(role)) {
    return res.status(400).json({ message: "Name, email and a valid staff role are required" });
  }
  const existing = await User.findOne({ email, _id: { $ne: user._id } });
  if (existing) return res.status(409).json({ message: "Email already exists" });

  user.name = name;
  user.email = email;
  user.role = role;
  if (password) {
    if (password.length < 8) return res.status(400).json({ message: "Password must be at least 8 characters" });
    user.password = await bcrypt.hash(password, 10);
  }
  await user.save();
  res.json({ id: user._id, name: user.name, email: user.email, role: user.role });
});

router.delete("/staff/:id", protect, allowRoles("admin"), async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: "Staff account not found" });
  if (user.role === "admin") return res.status(403).json({ message: "Cannot delete admin account" });
  await user.deleteOne();
  res.json({ message: "Staff account deleted" });
});

router.post("/admin/change-password", protect, allowRoles("admin"), async (req, res) => {
  const currentPassword = String(req.body.currentPassword || "");
  const newPassword = String(req.body.newPassword || "");
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ message: "Current password and new password are required" });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ message: "New password must be at least 8 characters" });
  }
  const user = await User.findById(req.user.id);
  if (!user || user.role !== "admin") {
    return res.status(403).json({ message: "Only admin accounts can use this endpoint" });
  }
  const matches = await bcrypt.compare(currentPassword, user.password);
  if (!matches) {
    return res.status(400).json({ message: "Current password is incorrect" });
  }
  if (currentPassword === newPassword) {
    return res.status(400).json({ message: "New password must be different from current password" });
  }
  user.password = await bcrypt.hash(newPassword, 10);
  await user.save();
  res.json({ message: "Admin password changed successfully" });
});

router.post("/forgot-password", forgotPasswordLimiter, async (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  if (!email || !EMAIL_REGEX.test(email)) {
    return res.status(400).json({ message: "Please enter a valid email address" });
  }

  const genericMessage = "If an account with that email exists, a 6-digit verification OTP has been sent (valid for 10 minutes).";
  const user = await User.findOne({ email }).select(RESET_FIELDS);
  if (!user) {
    return res.json({ message: genericMessage });
  }

  const now = Date.now();
  if (user.resetOtpLastSentAt && now - new Date(user.resetOtpLastSentAt).getTime() < RESEND_COOLDOWN_MS) {
    return res.json({ message: genericMessage });
  }

  const previous = {
    resetOtpHash: user.resetOtpHash,
    resetOtpExpiresAt: user.resetOtpExpiresAt,
    resetOtpAttempts: user.resetOtpAttempts,
    resetOtpLastSentAt: user.resetOtpLastSentAt,
    resetTokenHash: user.resetTokenHash,
    resetTokenExpiresAt: user.resetTokenExpiresAt
  };

  const otp = crypto.randomInt(100000, 1000000).toString();
  user.resetOtpHash = hashSecret(otp);
  user.resetOtpExpiresAt = new Date(now + OTP_TTL_MS);
  user.resetOtpAttempts = 0;
  user.resetOtpLastSentAt = new Date(now);
  user.resetTokenHash = null;
  user.resetTokenExpiresAt = null;
  await user.save();

  try {
    await sendOtpEmail({ to: user.email, name: user.name, otp });
  } catch (err) {
    user.resetOtpHash = previous.resetOtpHash;
    user.resetOtpExpiresAt = previous.resetOtpExpiresAt;
    user.resetOtpAttempts = previous.resetOtpAttempts;
    user.resetOtpLastSentAt = previous.resetOtpLastSentAt;
    user.resetTokenHash = previous.resetTokenHash;
    user.resetTokenExpiresAt = previous.resetTokenExpiresAt;
    await user.save();
    console.error("[TableTap] Failed to send OTP email:", err.message);
    return res.status(500).json({ message: "Unable to send verification email right now. Please try again later or contact the administrator." });
  }

  res.json({ message: genericMessage });
});

router.post("/verify-otp", verifyOtpLimiter, async (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  const otp = String(req.body.otp || "").trim();

  if (!email || !EMAIL_REGEX.test(email) || !OTP_REGEX.test(otp)) {
    return res.status(400).json({ message: "Please enter a valid email and 6-digit OTP" });
  }

  const genericError = "Invalid or expired OTP. Please request a new one.";
  const user = await User.findOne({ email }).select(RESET_FIELDS);
  if (!user || !user.resetOtpHash || !user.resetOtpExpiresAt) {
    return res.status(400).json({ message: genericError });
  }

  if (Date.now() > new Date(user.resetOtpExpiresAt).getTime()) {
    clearOtpFields(user);
    await user.save();
    return res.status(400).json({ message: genericError });
  }

  if ((user.resetOtpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
    clearOtpFields(user);
    await user.save();
    return res.status(400).json({ message: "Too many incorrect attempts. Please request a new OTP." });
  }

  const candidateHash = hashSecret(otp);
  if (!hashesMatch(user.resetOtpHash, candidateHash)) {
    user.resetOtpAttempts = (user.resetOtpAttempts || 0) + 1;
    if (user.resetOtpAttempts >= MAX_OTP_ATTEMPTS) {
      clearOtpFields(user);
      await user.save();
      return res.status(400).json({ message: "Too many incorrect attempts. Please request a new OTP." });
    }
    await user.save();
    return res.status(400).json({ message: genericError });
  }

  clearOtpFields(user);
  const resetToken = crypto.randomBytes(32).toString("hex");
  user.resetTokenHash = hashSecret(resetToken);
  user.resetTokenExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
  await user.save();

  res.json({ message: "OTP verified successfully.", resetToken });
});

router.post("/reset-password", resetPasswordLimiter, async (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  const resetToken = String(req.body.resetToken || "").trim();
  const newPassword = String(req.body.newPassword || "");
  const confirmPassword = req.body.confirmPassword !== undefined ? String(req.body.confirmPassword) : undefined;

  if (!email || !EMAIL_REGEX.test(email) || !resetToken || !newPassword) {
    return res.status(400).json({ message: "Email, verification token, and new password are required" });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ message: "New password must be at least 8 characters" });
  }
  if (confirmPassword !== undefined && newPassword !== confirmPassword) {
    return res.status(400).json({ message: "Passwords do not match" });
  }

  const genericError = "Password reset session is invalid or expired. Please request a new OTP.";
  const user = await User.findOne({ email }).select(RESET_FIELDS);
  if (!user || !user.resetTokenHash || !user.resetTokenExpiresAt) {
    return res.status(400).json({ message: genericError });
  }

  if (Date.now() > new Date(user.resetTokenExpiresAt).getTime()) {
    clearAllResetFields(user);
    await user.save();
    return res.status(400).json({ message: genericError });
  }

  if (!hashesMatch(user.resetTokenHash, hashSecret(resetToken))) {
    return res.status(400).json({ message: genericError });
  }

  user.password = await bcrypt.hash(newPassword, 10);
  clearAllResetFields(user);
  await user.save();

  res.json({ message: "Password reset successful. You can now sign in with your new password." });
});

export default router;
