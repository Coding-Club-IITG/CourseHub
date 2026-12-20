import "dotenv/config";
import announcements from "./modules/notifications/announcements.js";
import notifications from "./modules/notifications/routes.js";
import { studentHelp, adminHelp } from "./modules/help/routes.js";
import { prepareInbox, removeThreads } from "./modules/help/models.js";
import { prepareOperations } from "./modules/operations/record.js";
import { invalidSettings } from "./config/runtime.js";
import { apiError } from "./middleware/api-error.js";
import { activity } from "./utils/activity.js";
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
import ua from "express-useragent";
import config from "./config/default.js";
import {
  flushLogging,
  lifecycleLogger,
  opsHttpMiddleware,
} from "./utils/logger.js";
import { discordWorker } from "./modules/academic/discord.js";
import { refreshAcademicData } from "./modules/academic/calendar.js";
import connectDatabase from "./services/connect-db.js";
import catchAsync from "./utils/catch-async.js";
import User from "./modules/user/user.model.js";
import { studentSessions } from "./modules/auth/session.js";
import authRoutes from "./modules/auth/auth.routes.js";
import { registeredBR } from "./modules/br/registry.js";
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
let activityTimer;
let shutdownPromise;

app.use(opsHttpMiddleware);
app.use(cors({ origin: origins, credentials: true }));
app.use("/api", requireWriteOrigin);
app.use("/api/health", healthRoutes(mongoose.connection));
app.use(express.static("static"));
app.use(express.json());
app.use(cookieParser());
app.use(ua.express());
app.use("/api/auth", authRoutes);
app.use("/api/user", userRoutes);
app.use("/api/file", onedriveRoutes);
app.use("/api/course", courseRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/event", eventRoutes);
app.use("/api/contribution", contributionRoutes);
app.use("/api/notifications", notifications);
app.use("/api/admin/announcements", announcements);
app.use("/api/help", studentHelp);
app.use("/api/admin/help", adminHelp);
app.use("/api/admin", adminRoutes);
app.use("/api/br", brRoutes);
app.use("/api/files", fileRoutes);
app.use("/api/folder", folderRoutes);
app.use("/api/year", yearRoutes);
app.use("/api/student", studentRoutes);
app.use("/api", (_req, res) =>
  res.status(404).json({ error: true, message: "API route not found" }),
);
app.use(seoRoutes);

app.use(
  "/homepage",
  catchAsync(async (req, res) => {
    const user = await studentSessions.account(req, User);
    if (!user) return res.redirect(config.clientURL);
    return res.json({
      ...user.toObject(),
      isBR: await registeredBR(user.email),
    });
  }),
);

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
      discordWorker.stop(),
      thumbnailWorker.stop(),
      uploadWorker.stop(),
      removalWorker.stop(),
    ]);
    await mongoose.disconnect();
    clearInterval(activityTimer);
    activity.rotate(new Date(), true);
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

export async function start() {
  const invalid = invalidSettings();
  if (invalid.length) {
    // Log the names of invalid settings without their values
    lifecycleLogger.error("Invalid configuration for " + invalid.join(", "));
    throw new Error("Invalid server configuration");
  }
  await connectDatabase();
  await prepareOperations();
  await prepareInbox();
  await refreshAcademicData();
  scheduler = setInterval(
    () =>
      refreshAcademicData().catch(() =>
        lifecycleLogger.warn("Academic refresh failed"),
      ),
    30000,
  );
  scheduler.unref();
  cleanup = setInterval(
    () =>
      removeThreads({ expires: { $lte: new Date() } }, 20).catch(() =>
        lifecycleLogger.warn("Help cleanup failed"),
      ),
    60000,
  );
  cleanup.unref();
  discordWorker.start();
  removalWorker.start();
  uploadWorker.start();
  thumbnailWorker.start();
  activityTimer = setInterval(() => activity.rotate(), 60_000);
  activityTimer.unref();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    // Only nginx needs to reach the production API
    const host =
      process.env.NODE_ENV === "production" ? "127.0.0.1" : undefined;
    server.listen(config.port, host, resolve);
  });
  lifecycleLogger.info("Server ready", {
    attributes: {
      component: "server",
      operation: "listen",
      outcome: "success",
    },
  });
  if (process.connected) process.send("ready");
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  start().catch((error) => void terminate({ error, exitCode: 1 }));
}

export { app, server };
