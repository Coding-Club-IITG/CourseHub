import {
  createOpsLogger,
  LOG_EVENT_LEVELS,
} from "@coding-club-iitg/ops-logger";
import { createExpressOpsLogger } from "@coding-club-iitg/ops-logger/express";

export function readLoggingConfig(env = process.env) {
  const flag = env.OPS_LOGGING_ENABLED;
  if (flag !== "true" && flag !== "false")
    throw new TypeError("OPS_LOGGING_ENABLED must be explicitly true or false");
  if (flag === "false" || env.NODE_ENV !== "production")
    return { enabled: false };

  const ingestionUrl = env.OPS_LOG_INGEST_URL;
  const secret = env.OPS_LOG_INGEST_SECRET;
  if (
    !URL.canParse(ingestionUrl) ||
    new URL(ingestionUrl).protocol !== "https:"
  )
    throw new TypeError("OPS_LOG_INGEST_URL must use HTTPS in production");
  if (
    !secret ||
    secret.trim().length < 32 ||
    /placeholder|change[-_ ]?me|disabled/i.test(secret)
  )
    throw new TypeError(
      "OPS_LOG_INGEST_SECRET must be a non-placeholder secret of at least 32 characters",
    );
  return { enabled: true, ingestionUrl, secret };
}

const baseConfig = {
  project: "coursehub",
  service: "coursehub-backend",
  // Provider exceptions may include credentials or submitted data
  captureErrors: false,
  ...readLoggingConfig(),
};
export const telemetryEnabled = baseConfig.enabled;
const expressLogging = createExpressOpsLogger({
  ...baseConfig,
  httpExportLevels: LOG_EVENT_LEVELS,
});
export const opsHttpMiddleware = expressLogging.middleware;
export const getCorrelationId = expressLogging.getCorrelationId;

// Ops searches message text and accepts one CourseHub service
function applicationLogger(options) {
  const sink = createOpsLogger(options);
  const jobs = process.env.COURSEHUB_ROLE === "jobs";
  const tagged = { ...sink };
  for (const level of LOG_EVENT_LEVELS) {
    tagged[level] = (message, details) => {
      const attributes = details?.attributes;
      if (!jobs && !attributes?.jobName) return sink[level](message, details);
      sink[level]("Jobs · " + message, {
        ...details,
        attributes: { component: "jobs", ...attributes },
      });
    };
  }
  return tagged;
}

// A burst of HTTP events must not crowd out errors or activity reports
export const logger = applicationLogger({ ...baseConfig, getCorrelationId });
export const lifecycleLogger = applicationLogger({
  ...baseConfig,
  exportLevels: LOG_EVENT_LEVELS,
});
export async function flushLogging() {
  return Promise.all([
    logger.flush(),
    expressLogging.logger.flush(),
    lifecycleLogger.flush(),
  ]);
}
export default logger;
