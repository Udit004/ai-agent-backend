import { NodeSDK } from "@opentelemetry/sdk-node";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { ExpressInstrumentation } from "@opentelemetry/instrumentation-express";
import { MongooseInstrumentation } from "@opentelemetry/instrumentation-mongoose";

const isOtelEnabled = process.env.OTEL_ENABLED === "true";

let sdk = null;

if (isOtelEnabled) {
  const baseEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.replace(/\/$/, "");
  const tracesUrl =
    process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT ||
    (baseEndpoint ? `${baseEndpoint}/v1/traces` : "http://otel-collector:4318/v1/traces");

  const traceExporter = new OTLPTraceExporter({
    url: tracesUrl,
    timeoutMillis: 2000,
  });

  sdk = new NodeSDK({
    serviceName: process.env.OTEL_SERVICE_NAME || "agentic-ai-backend",
    traceExporter,
    instrumentations: [
      new HttpInstrumentation({
        ignoreIncomingRequestHook: (req) => {
          const url = req.url || "";
          return url === "/health" || url === "/api/status" || url === "/metrics";
        },
      }),
      new ExpressInstrumentation(),
      new MongooseInstrumentation(),
    ],
  });

  try {
    sdk.start();
    console.log(`OTel tracing enabled -> ${tracesUrl}`);
  } catch (err) {
    console.warn("OTel tracing failed to start (continuing without traces):", err.message);
  }
}

export const shutdownOtel = async () => {
  if (!sdk) return;
  try {
    await sdk.shutdown();
  } catch (err) {
    console.warn("OTel shutdown error:", err.message);
  }
};
