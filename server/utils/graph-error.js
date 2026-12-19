export function logGraphError(logger) {
  logger.error("Microsoft Graph request failed", {
    attributes: {
      dependency: "microsoft-graph",
      operation: "request",
      outcome: "failure",
      retryable: true,
    },
  });
}
