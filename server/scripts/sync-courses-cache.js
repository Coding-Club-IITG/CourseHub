// npm --prefix server run sync-cache
// Sync this term's portal registrations, catalogue and student lists

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import mongoose from "mongoose";

import dotenv from "dotenv";
import { databaseTarget } from "../config/database-target.js";
import { academicTerm } from "../config/academic.js";
import { publishRegistrations } from "../modules/course/registrations.js";
import {
  lifecycleLogger,
  flushLogging,
  getCorrelationId,
} from "../utils/logger.js";

const __filename = fileURLToPath(import.meta.url);
dotenv.config({ path: path.join(path.dirname(__filename), "../.env") });

const jobs = new Map();
export function runSync({
  correlationId = getCorrelationId() || randomUUID(),
} = {}) {
  const academic = academicTerm();
  const key = academic.session + "/" + academic.currentYear;
  if (!jobs.has(key))
    jobs.set(
      key,
      refresh(academic, correlationId).finally(() => jobs.delete(key)),
    );
  return jobs.get(key);
}
async function refresh(academic, correlationId) {
  lifecycleLogger.info("Course cache job started", {
    correlationId,
    attributes: {
      jobName: "course-cache",
      operation: "course-cache-sync",
      outcome: "started",
    },
  });
  try {
    const result = await publishRegistrations(academic);
    lifecycleLogger.info("Course cache job completed", {
      correlationId,
      attributes: {
        dependency: "mongodb",
        jobName: "course-cache",
        operation: "course-cache-sync",
        outcome: "success",
      },
    });
    return result;
  } catch (error) {
    lifecycleLogger.error("Course cache job failed", {
      error,
      correlationId,
      attributes: {
        dependency: "academic-portal",
        jobName: "course-cache",
        operation: "course-cache-sync",
        outcome: "failure",
        retryable: true,
      },
    });
    throw error;
  }
}

if (process.argv[1] === __filename) {
  const correlationId = randomUUID();
  let exitCode = 0;
  try {
    await mongoose.connect(databaseTarget(), {
      serverSelectionTimeoutMS: 5000,
    });
    await runSync({ correlationId });
  } catch {
    exitCode = 1;
  } finally {
    await mongoose.disconnect();
    await flushLogging();
    process.exit(exitCode);
  }
}
