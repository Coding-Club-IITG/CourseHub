import { model, Schema } from "mongoose";
import {
  academicTerm,
  indianTime,
  termId,
  termStart,
  toISTDateString,
} from "../../config/academic.js";
import { createWorker, jobFields } from "../../services/durable-worker.js";
import { registrationSyncEnabled } from "../../services/registration-portal.js";
import logger from "../../utils/logger.js";
import { atomic, operation, record } from "../operations/record.js";
import { enqueueRegistrationFailure } from "../notifications/outbox.js";
import { syncRegistrations, system } from "./registration-sync.js";
import { stale } from "./store.js";

const Job = model(
  "RegistrationJob",
  new Schema(
    {
      _id: String,
      term: String,
      ...jobFields,
      expires: { type: Date, expires: 0 },
    },
    { versionKey: false },
  ),
);
const day = 86400000;

// Catch up only the latest due run, even after several weeks offline
export function registrationRun(now = new Date()) {
  const term = termId(academicTerm(now));
  const today = toISTDateString(now);
  const sinceMonday = (new Date(today).getUTCDay() + 6) % 7;
  let monday = +indianTime(today, "23:00") - sinceMonday * day;
  if (monday > now) monday -= 7 * day;
  const due = new Date(Math.max(monday, +indianTime(termStart(term))));
  return { _id: term + "/" + due.toISOString(), term, due };
}

const finished = () => ({
  $set: { due: null, expires: new Date(Date.now() + 30 * day) },
  $unset: { claim: 1 },
});

async function attempt(row, _checkpoint, signal) {
  const key = { _id: row._id, claim: row.claim };
  if (row._id !== registrationRun()._id) {
    await Job.updateOne(key, finished());
    return;
  }
  if (row.attempts > 3) throw new Error("Registration retry limit");
  await syncRegistrations({
    term: row.term,
    signal,
    async finish(session) {
      // Commit the receipt in the same transaction as the roster
      if (row._id !== registrationRun()._id) throw stale();
      const receipt = await Job.updateOne(key, finished(), { session });
      if (!receipt.matchedCount) throw stale();
    },
  });
}

async function failed(key, row) {
  if (row.attempts < 3) {
    const minutes = row.attempts === 1 ? 15 : 60;
    await Job.updateOne(key, {
      $set: { due: new Date(Date.now() + minutes * 60000) },
      $unset: { claim: 1 },
    });
  } else {
    await atomic(async (session) => {
      const result = await Job.updateOne(key, finished(), { session });
      if (!result.matchedCount || row._id !== registrationRun()._id) return;
      await record(
        session,
        operation(system, "Registration sync failed", row.term, {
          term: row.term,
        }),
      );
      await enqueueRegistrationFailure(row, session);
    });
  }
  return true;
}

export function createRegistrationWorker() {
  const worker = createWorker(
    Job,
    attempt,
    () => {},
    failed,
    registrationSyncEnabled,
  );
  let timer, running, scheduled;
  async function tick() {
    if (!registrationSyncEnabled()) return;
    const run = registrationRun();
    if (scheduled !== run._id) {
      await Job.updateOne(
        { _id: run._id },
        { $setOnInsert: run },
        { upsert: true },
      );
      scheduled = run._id;
    }
    await worker.runOnce();
  }
  function run() {
    running ??= tick()
      .catch(() =>
        logger.warn("Registration job deferred", {
          attributes: {
            jobName: "registrations",
            operation: "schedule",
            outcome: "failure",
            retryable: true,
          },
        }),
      )
      .finally(() => {
        running = null;
      });
    return running;
  }
  return {
    runOnce: tick,
    start() {
      if (timer || !registrationSyncEnabled()) return;
      run();
      timer = setInterval(run, 60000);
      timer.unref();
    },
    async stop() {
      clearInterval(timer);
      timer = null;
      await running;
    },
  };
}
export const registrationWorker = createRegistrationWorker();
