import "dotenv/config";
import announcements from "./modules/notifications/announcements.js";
import notifications from "./modules/notifications/routes.js";
import { studentHelp, adminHelp } from "./modules/help/routes.js";
import { prepareInbox, removeThreads } from "./modules/help/models.js";
import { prepareOperations } from "./modules/operations/record.js";
import { invalidSettings } from "./config/runtime.js";
import { apiError } from "./middleware/api-error.js";
import { activity, trackActivity } from "./utils/activity.js";
import { thumbnailWorker } from "./services/thumbnail-repair.js";
import { uploadWorker } from "./services/upload-file.js";
import { removalWorker } from "./modules/file/removal.js";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import cors from "cors";
import { origins, requireWriteOrigin } from "./middleware/origin.js";
import express from "express";
import cookieParser from "cookie-parser";
import config from "./config/default.js";
import {
  flushLogging,
  lifecycleLogger,
  opsHttpMiddleware,
  telemetryEnabled,
} from "./utils/logger.js";
import { Delivery } from "./modules/notifications/outbox.js";
import { discordWorker } from "./modules/notifications/discord.js";
import { registrationWorker } from "./modules/academic/registration-job.js";
import { refreshAcademicData } from "./modules/academic/calendar.js";
import { startBudgets, stopBudgets } from "./services/request-budgets.js";
import connectDatabase from "./services/connect-db.js";
import authRoutes from "./modules/auth/auth.routes.js";
import userRoutes from "./modules/user/user.routes.js";
import onedriveRoutes from "./modules/onedrive/onedrive.routes.js";
import courseRoutes from "./modules/course/course.routes.js";
import searchRoutes from "./modules/search/search.routes.js";
import eventRoutes from "./modules/event/event.routes.js";
import healthRoutes from "./modules/health/health.routes.js";
import contributionRoutes from "./modules/contribution/contribution.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";
import brRoutes from "./modules/br/br.routes.js";
import fileRoutes from "./modules/file/file.routes.js";
import folderRoutes from "./modules/folder/folder.routes.js";
import yearRoutes from "./modules/year/year.routes.js";
import studentRoutes from "./modules/student/student.routes.js";
import seoRoutes from "./modules/seo/seo.routes.js";
import seoMiddleware from "./middleware/seo.js";

const app = express();
const server = http.createServer(app);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
let scheduler;
let cleanup;
let cleaning;
let activityTimer;
let shutdownPromise;

app.use(opsHttpMiddleware);
app.use(cors({ origin: origins, credentials: true }));
app.use("/api", requireWriteOrigin);
app.use("/api/health", healthRoutes(mongoose.connection));
app.use(express.static("static"));
app.use(express.json());
app.use(cookieParser());
app.use("/api/auth", authRoutes);
app.use("/api/user", userRoutes);
app.use("/api/file", onedriveRoutes);
app.use("/api/course", courseRoutes);
app.use("/api/search", trackActivity, searchRoutes);
app.use("/api/event", eventRoutes);
app.use("/api/contribution", contributionRoutes);
app.use("/api/notifications", notifications);
app.use("/api/admin/announcements", announcements);
app.use("/api/help", trackActivity, studentHelp);
app.use("/api/admin/help", adminHelp);
app.use("/api/admin", adminRoutes);
app.use("/api/br", brRoutes);
app.use("/api/files", trackActivity, fileRoutes);
app.use("/api/folder", trackActivity, folderRoutes);
app.use("/api/year", trackActivity, yearRoutes);
app.use("/api/student", studentRoutes);
app.use("/api", (_req, res) =>
  res.status(404).json({ error: true, message: "API route not found" }),
);
app.use(seoRoutes);

app.use("/browse", seoMiddleware);

app.get("/{*splat}", (req, res) =>
  res.sendFile(path.resolve(__dirname, "static", "index.html")),
);

app.use(apiError);

async function closeServer() {
  if (!server.listening) return;
  await new Promise((resolve) => server.close(resolve));
}

export function shutdown({ signal, error, exitCode }) {
  if (shutdownPromise) return shutdownPromise;
  shutdownPromise = (async () => {
    const details = {
      attributes: {
        component: "server",
        operation: "shutdown",
        outcome: error ? "failure" : "success",
        ...(signal ? { signal } : {}),
        exitCode,
      },
    };
    if (error)
      lifecycleLogger.fatal("Server terminating after fatal process error", {
        ...details,
        error,
      });
    else lifecycleLogger.info("Server shutdown started", details);
    clearInterval(scheduler);
    clearInterval(cleanup);
    await closeServer();
    await Promise.all([
      registrationWorker.stop(),
      discordWorker.stop(),
      thumbnailWorker.stop(),
      uploadWorker.stop(),
      removalWorker.stop(),
      cleaning,
    ]);
    clearInterval(activityTimer);
    if (activityTimer) await activity.stop();
    stopBudgets();
    await mongoose.disconnect();
    await flushLogging();
  })();
  return shutdownPromise;
}

async function terminate(options) {
  try {
    await shutdown(options);
  } finally {
    process.exit(options.exitCode);
  }
}

process.once("SIGINT", () => void terminate({ signal: "SIGINT", exitCode: 0 }));
process.once(
  "SIGTERM",
  () => void terminate({ signal: "SIGTERM", exitCode: 0 }),
);
process.once(
  "uncaughtException",
  (error) => void terminate({ error, exitCode: 1 }),
);
process.once(
  "unhandledRejection",
  (error) => void terminate({ error, exitCode: 1 }),
);

export async function start(role = "combined") {
  const invalid = invalidSettings();
  if (!["api", "jobs", "combined"].includes(role))
    invalid.push("COURSEHUB_ROLE");
  if (role === "api" && !process.env.REDIS_URL?.trim())
    invalid.push("REDIS_URL");
  if (invalid.length) {
    // Log the names of invalid settings without their values
    lifecycleLogger.error("Invalid configuration for " + invalid.join(", "));
    throw new Error("Invalid server configuration");
  }
  const redis =
    role !== "jobs" ? await startBudgets(process.env.REDIS_URL) : undefined;
  await connectDatabase();
  await prepareOperations();
  await prepareInbox();
  await Delivery.init();
  await refreshAcademicData();
  scheduler = setInterval(
    () =>
      refreshAcademicData().catch(() =>
        lifecycleLogger.warn("Academic refresh failed"),
      ),
    30000,
  );
  scheduler.unref();
  if (role !== "api") await startJobs();
  if (role !== "jobs") await listen(redis);
  lifecycleLogger.info(
    role === "jobs" ? "Background worker ready" : "Server ready",
    {
      attributes: { component: role, operation: "start", outcome: "success" },
    },
  );
  if (process.connected) process.send("ready");
  return server;
}

async function startJobs() {
  await discordWorker.start();
  registrationWorker.start();
  removalWorker.start();
  uploadWorker.start();
  thumbnailWorker.start();
  cleanup = setInterval(() => {
    cleaning ??= removeThreads({ expires: { $lte: new Date() } }, 20)
      .catch(() =>
        lifecycleLogger.warn("Help cleanup failed", {
          attributes: {
            jobName: "help",
            operation: "cleanup",
            outcome: "failure",
            retryable: true,
          },
        }),
      )
      .finally(() => {
        cleaning = null;
      });
  }, 60000);
}

async function listen(redis) {
  if (telemetryEnabled) {
    activity.start(redis);
    activityTimer = setInterval(() => activity.tick(), 60_000);
    activityTimer.unref();
  }
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    // Only nginx needs to reach the production API
    const host =
      process.env.NODE_ENV === "production" ? "127.0.0.1" : undefined;
    server.listen(config.port, host, resolve);
  });
}

export function run(role) {
  start(role).catch((error) => void terminate({ error, exitCode: 1 }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) run("combined");

export { app, server };
