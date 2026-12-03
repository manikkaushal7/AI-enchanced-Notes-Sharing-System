import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import path from "path";
import adminRoutes from "./routes/adminRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import messageRoutes from "./routes/messageRoutes.js";
import noteRoutes from "./routes/noteRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import { sendTransactionalEmail } from "./utils/mailer.js";
import aiRoutes from "./routes/aiRoutes.js";

import fs from "fs";

if (fs.existsSync(path.resolve("backend/.env"))) {
  dotenv.config({ path: path.resolve("backend/.env") });
} else {
  dotenv.config();
}

const app = express();
const defaultAllowedOrigins = ["http://localhost:5173", "http://localhost:5174"];
const configuredOrigins = process.env.CLIENT_URL
  ?.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const allowedOrigins = [...new Set([...(configuredOrigins || []), ...defaultAllowedOrigins])];

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true
  })
);
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use("/uploads", express.static(path.resolve("uploads")));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/test-email", async (req, res) => {
  try {
    const { to, subject, htmlContent } = req.body;

    if (!to || !subject || !htmlContent) {
      return res.status(400).json({
        message: "Missing required fields: to, subject, htmlContent"
      });
    }

    await sendTransactionalEmail({ to, subject, htmlContent });

    return res.json({
      success: true,
      message: `Email sent successfully to ${to}`
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/users", userRoutes);
app.use("/api/notes", noteRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/ai", aiRoutes);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: "Something went wrong." });
});

export default app;
