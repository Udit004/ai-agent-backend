import crypto from "node:crypto";
import { trace } from "@opentelemetry/api";

const SKIP_PATHS = new Set(["/health", "/metrics"]);

/**
 * Structured JSON request logger for production (stdout/Loki friendly).
 * Skips /health and /metrics to avoid probe/scrape noise and never logs secrets or bodies.
 */
export const requestLogger = (req, res, next) => {
  if (SKIP_PATHS.has(req.path)) {
    return next();
  }

  const startNs = process.hrtime.bigint();
  const requestId = req.headers["x-request-id"] || crypto.randomUUID();
  res.setHeader("X-Request-Id", requestId);

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    const statusCode = res.statusCode;
    const level = statusCode >= 500 ? "error" : statusCode >= 400 ? "warn" : "info";
    const route = req.route?.path ? `${req.baseUrl || ""}${req.route.path}` : "unmatched";
    const forwardedFor = req.headers["x-forwarded-for"];
    const clientIp =
      req.headers["cf-connecting-ip"] ||
      (typeof forwardedFor === "string" ? forwardedFor.split(",")[0].trim() : undefined) ||
      req.ip;

    const activeSpan = trace.getActiveSpan();
    const spanCtx = activeSpan?.spanContext();

    const entry = {
      timestamp: new Date().toISOString(),
      level,
      type: "http_request",
      requestId,
      ...(spanCtx ? { trace_id: spanCtx.traceId, span_id: spanCtx.spanId } : {}),
      method: req.method,
      path: req.path,
      route,
      statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      ip: clientIp,
      userAgent: req.get("user-agent") || undefined,
    };

    const line = JSON.stringify(entry);
    if (level === "error") {
      console.error(line);
    } else {
      console.log(line);
    }
  });

  next();
};
