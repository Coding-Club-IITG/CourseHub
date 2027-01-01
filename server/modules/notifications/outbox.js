import { model, Schema } from "mongoose";
import { createWorker, jobFields } from "../../services/durable-worker.js";
import logger from "../../utils/logger.js";
import { webhook } from "./webhook.js";

// Reuse the daily receipts across upgrades and rollbacks
export const Delivery = model(
  "AlertDelivery",
  new Schema(
    {
      _id: String,
      ...jobFields,
      kind: String,
      term: String,
      request: Schema.Types.ObjectId,
      waitingSince: Date,
      deadline: Date,
      status: String,
      reason: String,
      attemptedAt: Date,
      retryAt: Date,
      expires: { type: Date, expires: 0 },
    },
    { versionKey: false, writeConcern: { w: "majority" } },
  ),
  "semesterdeliveries",
);

export async function enqueueHelp(thread, session) {
  if (!webhook(process.env.DISCORD_ALERT_WEBHOOK_URL)) return;
  await Delivery.updateOne(
    { _id: "help:" + thread._id + ":" + thread.revision },
    {
      $setOnInsert: {
        kind: "help",
        request: thread._id,
        waitingSince: thread.waitingSince,
        status: "queued",
        due: new Date(),
      },
    },
    { session, upsert: true },
  );
}

export async function enqueueRegistrationFailure(row, session) {
  if (!webhook(process.env.DISCORD_ALERT_WEBHOOK_URL)) return;
  await Delivery.updateOne(
    { _id: "registrations:" + row._id },
    {
      $setOnInsert: {
        term: row.term,
        kind: "registrations",
        status: "queued",
        due: new Date(),
        deadline: new Date(Date.now() + 86400000),
      },
    },
    { upsert: true, session },
  );
}

const maxAttempts = 12;
const retention = 30 * 86400000;
async function complete(key, row, { status, reason, retryAfter = 0 }) {
  const attemptedAt = new Date();
  let due = null;
  if (status === "retry") {
    const backoff = Math.min(3600000, 1000 * 2 ** row.attempts);
    const delay = Math.max(retryAfter, backoff + Math.random() * 1000);
    if (row.attempts >= maxAttempts) status = "failed";
    else if (row.deadline && +attemptedAt + delay >= +row.deadline)
      status = "skipped";
    else due = new Date(+attemptedAt + delay);
  }
  const result = await Delivery.updateOne(key, {
    $set: {
      status,
      reason: reason ?? null,
      attemptedAt,
      due,
      expires: due ? null : new Date(+attemptedAt + retention),
    },
    $unset: { claim: 1 },
  });
  if (result.matchedCount && ["failed", "retry"].includes(status)) {
    const category =
      /^(http-\d{3}|unconfirmed|interrupted|attempt-limit)$/.test(reason)
        ? reason
        : "unknown";
    logger.warn("Discord alert " + status + " (" + category + ")", {
      attributes: {
        jobName: row.kind,
        operation: "discord",
        outcome: "failure",
        retryable: status === "retry",
        attempt: row.attempts,
      },
    });
  }
}

export function createDeliveryWorker(deliver, canRun) {
  return createWorker(
    Delivery,
    async (row, _checkpoint, signal) => {
      if (row.attempts > maxAttempts)
        return { status: "failed", reason: "attempt-limit" };
      if (row.deadline && row.deadline <= new Date())
        return { status: "skipped", reason: "expired" };
      return deliver(row, signal);
    },
    complete,
    async (key, row) => {
      await complete(key, row, { status: "retry", reason: "interrupted" });
      return true;
    },
    canRun,
  );
}
