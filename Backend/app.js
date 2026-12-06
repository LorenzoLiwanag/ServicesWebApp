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

// Behind a reverse proxy (the Cloudflare tunnel, Render): TRUST_PROXY is how many proxy hops to trust, so
// rate limits and req.protocol see the real client IP and https. Default 1. Never `true`: that lets a
// client forge X-Forwarded-For. See deploy/render/NOTES.md for how the value is checked.
const trustProxyHops = Number(process.env.TRUST_PROXY ?? 1);
app.set("trust proxy", Number.isInteger(trustProxyHops) && trustProxyHops >= 0 ? trustProxyHops : 1);

// First-deploy aid: LOG_XFF_COUNT=true logs how many addresses X-Forwarded-For holds, once per distinct count
// (the right TRUST_PROXY for a real visitor equals that count). Counts only, never the addresses. Remove the
// variable once TRUST_PROXY is set.
if (process.env.LOG_XFF_COUNT === "true") {
  const seen = new Set();
  app.use((req, res, next) => {
    const header = req.headers["x-forwarded-for"];
    const count = header ? String(header).split(",").length : 0;
    if (seen.size < 5 && !seen.has(count)) {
      seen.add(count);
      console.log(`X-Forwarded-For has ${count} address(es) on ${req.method} ${req.path.slice(0, 30)}`);
    }
    next();
  });
}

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
  app.use(express.static(buildDir));
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api")) return next();
    // `root` (not a joined path): sendFile ignores paths that contain a dot-folder such as .claude.
    res.sendFile("index.html", { root: buildDir });
  });
}

export default app;
