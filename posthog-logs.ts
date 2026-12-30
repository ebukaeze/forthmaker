// Server-only PostHog log export (Node.js runtime). Loaded from instrumentation.ts.
// Only lines emitted through `posthogLogger` are exported; the app's existing
// console/logging output is untouched.
import { SeverityNumber } from "@opentelemetry/api-logs";
import { BatchLogRecordProcessor, LoggerProvider } from "@opentelemetry/sdk-logs";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";

const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;

function warnMissing(name: string) {
  if (process.env.NODE_ENV !== "production") {
    console.warn(
      `${name} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${name} is configured`,
    );
  }
}

let loggerProvider: LoggerProvider | undefined;

if (token && host) {
  loggerProvider = new LoggerProvider({
    resource: resourceFromAttributes({ "service.name": "forthmaker" }),
    processors: [
      new BatchLogRecordProcessor({
        exporter: new OTLPLogExporter({
          url: `${host.replace(/\/+$/, "")}/i/v1/logs`,
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }),
      }),
    ],
  });
} else {
  if (!token) warnMissing("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN");
  if (!host) warnMissing("NEXT_PUBLIC_POSTHOG_HOST");
}

// Dedicated logger for the PostHog exporter, taken from our own provider (not the global API).
const logger = loggerProvider?.getLogger("forthmaker-server");

export function logServerEvent(
  body: string,
  attributes: Record<string, string | number | boolean> = {},
  severityNumber: SeverityNumber = SeverityNumber.INFO,
) {
  try {
    logger?.emit({ body, severityNumber, attributes });
  } catch {
    // Logging must never affect the app.
  }
}

let shutdownRegistered = false;

// Flush buffered logs when the server is shutting down. Emit-and-move-on elsewhere.
export function flushLogsOnShutdown() {
  if (!loggerProvider || shutdownRegistered) return;
  shutdownRegistered = true;
  const provider = loggerProvider;
  const onSignal = () => {
    logServerEvent("server_shutdown", { signal: "SIGTERM" });
    const timeout = new Promise<void>((resolve) => setTimeout(resolve, 2000));
    Promise.race([provider.shutdown().catch(() => undefined), timeout]);
  };
  process.once("SIGTERM", onSignal);
}
