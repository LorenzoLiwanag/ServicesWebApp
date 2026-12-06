import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import cors from "cors";
import authRoutes from "./src/routes/authRoutes.js";
import serviceRoutes from "./src/routes/serviceRoutes.js";
import providerRoutes from "./src/routes/providerRoutes.js";
import bookingRoutes from "./src/routes/bookingRoutes.js";
import notificationRoutes from "./src/routes/notificationRoutes.js";
import contactRoutes from "./src/routes/contactRoutes.js";
import conversationRoutes from "./src/routes/messageRoutes.js";
import adminRoutes from "./src/routes/adminRoutes.js";
import { requireAuth } from "./src/middleware/auth.js";
import { streamDepositProof } from "./src/controllers/paymentController.js";

const app = express();

// Behind the Cloudflare tunnel (or any single reverse proxy): trust one hop, so
// rate limits and req.protocol see the real client IP and https.
app.set("trust proxy", 1);

// Restrict CORS to known origins. In production, set CORS_ORIGINS (or
// FRONTEND_URL) to a comma-separated list of allowed origins. In development we
// also allow any localhost port, since Create React App picks a dynamic port.
const isProduction = process.env.NODE_ENV === "production";
const allowedOrigins = (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const corsOptions = (req, callback) => {
  callback(null, {
    credentials: true,
    origin(origin, cb) {
      // Allow non-browser / same-origin requests that send no Origin header.
      if (!origin) return cb(null, true);
      // Same origin as this request (the single-origin deployment serves the site and API together).
      if (origin === `${req.protocol}://${req.get("host")}`) return cb(null, true);
      if (!isProduction && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return cb(null, true);
      }
      if (allowedOrigins.includes(origin)) return cb(null, true);
      return cb(new Error("Not allowed by CORS"));
    },
  });
};

app.use(cors(corsOptions));
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.status(200).json({ message: "API is healthy" });
});

app.use("/api/auth", authRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/provider", providerRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api", contactRoutes);
app.use("/api/admin", adminRoutes);
app.get("/api/payments/:paymentId/proof", requireAuth, streamDepositProof);

// Serve the built frontend from the same origin, falling back to index.html for
// any non-/api GET so client-side routes (/admin, /login, ...) work on refresh.
const buildDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../services-web-app/build");
if (fs.existsSync(path.join(buildDir, "index.html"))) {
  let indexHtml = fs.readFileSync(path.join(buildDir, "index.html"), "utf8");
  // Optional notice bar for test sites (SITE_BANNER), added to the page here so the frontend stays untouched.
  if (process.env.SITE_BANNER) {
    const text = process.env.SITE_BANNER.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
    const bar = `<div style="background:#b45309;color:#fff;font:600 14px/1.4 system-ui,sans-serif;padding:8px 12px;text-align:center">${text}</div>`;
    indexHtml = indexHtml.replace(/<body[^>]*>/, (m) => m + bar);
  }
  app.use(express.static(buildDir, { index: false }));
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api")) return next();
    res.type("html").send(indexHtml);
  });
}

export default app;
