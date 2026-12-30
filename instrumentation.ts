export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { logServerEvent, flushLogsOnShutdown } = await import("./posthog-logs");
    flushLogsOnShutdown();
    // Fire and forget: never wait on log delivery during boot.
    logServerEvent("server_started", { runtime: "nodejs" });
  }
}
