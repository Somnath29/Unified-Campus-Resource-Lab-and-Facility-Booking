// src/services/email.ts
import nodemailer from "nodemailer";
import { env } from "../config/env";

/**
 * Very small wrapper around nodemailer that can be swapped for Resend or any other provider.
 * In development it logs the email to the console; in production it uses SMTP credentials from env.
 */
export async function sendEmail(to: string, subject: string, html: string, text?: string) {
  if (process.env.NODE_ENV !== "production") {
    console.log("✉️  Email (dev)", { to, subject, html, text });
    return;
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true", // true for 465, false for other ports
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  await transporter.sendMail({
    from: env.EMAIL_FROM ?? "no-reply@example.com",
    to,
    subject,
    html,
    text: text ?? html.replace(/<[^>]+>/g, ""),
  });
}
