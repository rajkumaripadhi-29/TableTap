import nodemailer from "nodemailer";

function isConfiguredValue(value) {
  if (!value) return false;
  const trimmed = String(value).trim();
  if (!trimmed) return false;
  const placeholders = ["your-email@gmail.com", "your-gmail-app-password"];
  return !placeholders.includes(trimmed.toLowerCase());
}

export function isMailConfigured() {
  return isConfiguredValue(process.env.GMAIL_USER) && isConfiguredValue(process.env.GMAIL_APP_PASSWORD);
}

function createTransporter() {
  if (!isMailConfigured()) {
    throw new Error("Gmail SMTP credentials are not configured");
  }
  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.GMAIL_USER.trim(),
      pass: process.env.GMAIL_APP_PASSWORD.replace(/\s+/g, "")
    }
  });
}

export async function sendOtpEmail({ to, name, otp }) {
  const transporter = createTransporter();
  const safeName = String(name || "User").trim();
  const fromAddress = process.env.GMAIL_USER.trim();

  await transporter.sendMail({
    from: `"TableTap" <${fromAddress}>`,
    to,
    subject: "TableTap Password Reset OTP",
    text: [
      `Hello ${safeName},`,
      "",
      "We received a request to reset your TableTap password.",
      `Your 6-digit verification OTP is: ${otp}`,
      "",
      "This OTP expires in 10 minutes and can be used only once.",
      "If you did not request a password reset, please ignore this email.",
      "",
      "— TableTap"
    ].join("\n"),
    html: `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e4eae3; border-radius: 14px; background: #ffffff; color: #1d2a25;">
        <h2 style="margin: 0 0 12px; color: #174b3d;">TableTap Password Reset</h2>
        <p style="margin: 0 0 14px; font-size: 14px; line-height: 1.6;">Hello ${safeName.replace(/[&<>"']/g, "")},</p>
        <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.6;">Use the following 6-digit verification code to reset your password:</p>
        <div style="margin: 18px 0; padding: 14px; text-align: center; border-radius: 10px; background: #f3f7f4; border: 1px dashed #9ab5a3; font-size: 28px; font-weight: 700; letter-spacing: 8px; color: #174b3d;">
          ${otp}
        </div>
        <p style="margin: 0 0 8px; font-size: 13px; color: #526158;">This OTP is valid for <strong>10 minutes</strong> and can be used only once.</p>
        <p style="margin: 0; font-size: 12px; color: #829087;">If you did not request this password reset, you can safely ignore this email.</p>
      </div>
    `
  });
}
