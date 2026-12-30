import "dotenv/config";
import "./observability/otel.js";
import http from "node:http";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import {
  register,
  httpRequestsTotal,
  httpRequestDurationSeconds,
} from "./observability/metrics.js";

// Import Routes
import authRoutes from "./routes/auth.routes.js";
import aiRoutes from "./routes/ai.routes.js";
import publicRoutes from "./routes/public.routes.js";
import { authMiddleware } from "./middleware/auth.middleware.js";
import { requestLogger } from "./middleware/requestLogger.js";
import { initPublicChatSocket } from "./sockets/publicChat.socket.js";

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
const allowedOrigins = [
  "https://udittiwari.in",
  "https://www.udittiwari.in",
  "https://uditportfolio-six.vercel.app",
  "https://pritikakumari.vercel.app",
  "http://localhost:3000",
];

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(express.json({ limit: "32kb" }));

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

// Start HTTP + Socket.IO Server - Use dynamic PORT for cloud platforms
const PORT = process.env.PORT || 5000;
const httpServer = http.createServer(app);
initPublicChatSocket(httpServer, allowedOrigins);

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
