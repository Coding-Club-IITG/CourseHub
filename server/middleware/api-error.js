import AppError from "../utils/app-error.js";
import logger from "../utils/logger.js";

// Only application-owned validation messages are suitable for display.
// Driver, parser and provider errors can contain submitted data or credentials.
export function publicError(error) {
  if (error instanceof AppError && error.status >= 400 && error.status < 500)
    return { status: error.status, message: error.message };
  if (error?.type === "entity.too.large")
    return { status: 413, message: "Request too large" };
  if (
    error?.type === "entity.parse.failed" ||
    error instanceof URIError ||
    ["CastError", "ValidationError"].includes(error?.name)
  )
    return { status: 400, message: "Invalid request" };
  if (error?.code === 11000)
    return { status: 409, message: "Record already exists" };
  if (
    [
      "MongooseServerSelectionError",
      "MongoServerSelectionError",
      "MongoNetworkError",
      "MongoNetworkTimeoutError",
    ].includes(error?.name)
  )
    return { status: 503, message: "Service unavailable. Try again later." };
  if (error instanceof AppError && [502, 503, 504].includes(error.status))
    return {
      status: error.status,
      message: "Service unavailable. Try again later.",
    };
  return { status: 500, message: "Something went wrong. Try again later." };
}

export function apiError(error, req, res, _next) {
  if (res.destroyed || req.aborted) return;
  const { status, message } = publicError(error);
  if (status >= 500)
    logger.error("Request failed", {
      attributes: {
        component: "express-error-handler",
        operation: "request",
        outcome: "failure",
        retryable: false,
      },
    });
  if (res.headersSent) return res.destroy();
  res
    .set("Cache-Control", "no-store")
    .status(status)
    .json({ error: true, message });
}
