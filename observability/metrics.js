import client from "prom-client";

export const register = new client.Registry();
client.collectDefaultMetrics({ register });

export const httpRequestsTotal = new client.Counter({
  name: "http_requests_total",
  help: "Total number of HTTP requests",
  labelNames: ["method", "route", "status_code"],
  registers: [register],
});

export const httpRequestDurationSeconds = new client.Histogram({
  name: "http_request_duration_seconds",
  help: "Duration of HTTP requests in seconds",
  labelNames: ["method", "route", "status_code"],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register],
});

export const llmRequestsTotal = new client.Counter({
  name: "llm_requests_total",
  help: "Total number of LLM requests",
  labelNames: ["provider", "model", "operation", "status"],
  registers: [register],
});

export const llmRequestDurationSeconds = new client.Histogram({
  name: "llm_request_duration_seconds",
  help: "Duration of LLM requests in seconds",
  labelNames: ["provider", "model", "operation"],
  buckets: [0.1, 0.25, 0.5, 1, 2.5, 5, 10, 20, 30],
  registers: [register],
});

export const socketConnectionsActive = new client.Gauge({
  name: "socket_connections_active",
  help: "Current number of active Socket.IO connections",
  registers: [register],
});

export const socketMessagesTotal = new client.Counter({
  name: "socket_messages_total",
  help: "Total number of Socket.IO chat messages processed",
  labelNames: ["status"],
  registers: [register],
});
