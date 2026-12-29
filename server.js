import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import client from "prom-client";

// Load env variables
dotenv.config();

// Import Routes
import authRoutes from "./routes/auth.routes.js";
import aiRoutes from "./routes/ai.routes.js";
import publicRoutes from "./routes/public.routes.js";
import { authMiddleware } from "./middleware/auth.middleware.js";
import { requestLogger } from "./middleware/requestLogger.js";

// MongoDB Connection
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB connected");
  } catch (error) {
    console.error("DB connection failed:", error);
    process.exit(1);
  }
};

connectDB();

// Create Express App
const app = express();
app.set("trust proxy", 1);

// Prometheus Metrics
const register = new client.Registry();
client.collectDefaultMetrics({ register });

const httpRequestsTotal = new client.Counter({
  name: "http_requests_total",
  help: "Total number of HTTP requests",
  labelNames: ["method", "route", "status_code"],
  registers: [register],
});

const httpRequestDurationSeconds = new client.Histogram({
  name: "http_request_duration_seconds",
  help: "Duration of HTTP requests in seconds",
  labelNames: ["method", "route", "status_code"],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register],
});

app.use((req, res, next) => {
  if (req.path === "/metrics") return next();
  const end = httpRequestDurationSeconds.startTimer();
  res.on("finish", () => {
    const route = req.route?.path ? `${req.baseUrl || ""}${req.route.path}` : "unmatched";
    const labels = {
      method: req.method,
      route,
      status_code: String(res.statusCode),
    };
    httpRequestsTotal.inc(labels);
    end(labels);
  });
  next();
});

app.use(requestLogger);

// Middlewares
// Configure CORS for frontend domain
app.use(
  cors({
    origin: [
      "https://udittiwari.in",
      "https://www.udittiwari.in",
      "https://uditportfolio-six.vercel.app",
      "http://localhost:3000",
    ],
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(express.json());

// Routes

// Register public routes BEFORE auth middleware (no auth required)
app.use("/api/public", publicRoutes);

// Protected routes (with auth middleware)
app.use("/api/ai", authMiddleware, aiRoutes);
app.use("/api/auth", authRoutes);

// Root Route
app.get("/", (req, res) => {
  res.send("Agentic AI Backend Running...");
});

// Health and status endpoints
const healthHandler = (req, res) => {
  res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
};

app.get("/health", healthHandler);
app.get("/api/status", healthHandler);

// Prometheus metrics endpoint (internal cluster access only)
app.get("/metrics", async (req, res) => {
  try {
    res.set("Content-Type", register.contentType);
    res.end(await register.metrics());
  } catch (error) {
    res.status(500).end(error.message);
  }
});

// Start Server - Use dynamic PORT for cloud platforms
const PORT = process.env.PORT || 5000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
