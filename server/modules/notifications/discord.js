import { model, Schema } from "mongoose";
import { registrationSyncEnabled } from "../../services/registration-portal.js";
import {
  academicTerm,
  termId,
  toISTDateString,
} from "../../config/academic.js";
import logger from "../../utils/logger.js";
import { scheduleSemester, semesterMessage } from "../academic/discord.js";
import { Request, pendingCount } from "../help/models.js";
import { createDeliveryWorker } from "./outbox.js";
import { postWebhook, verifyWebhook, webhook } from "./webhook.js";

const checkInterval = 15 * 60000;
const Endpoint = model(
  "DiscordEndpoint",
  new Schema(
    { _id: String, onlineUntil: Date, retryAt: Date },
    { versionKey: false },
  ),
);

async function helpMessage(row) {
  // A later reply can put the same request back in the queue
  const pending = await Request.exists({
    _id: row.request,
    status: "needs",
    waitingSince: row.waitingSince,
  });
  if (!pending) return;
  const count = await pendingCount();
  if (count)
    return { content: "CourseHub · Help requests needing a reply: " + count };
}

function registrationMessage(row) {
  if (!registrationSyncEnabled() || row.term !== termId(academicTerm())) return;
  return {
    content:
      "CourseHub couldn’t refresh registrations for " +
      row.term +
      ". Saved course lists are unchanged. Check Operations.",
  };
}

export function createDiscordWorker(env = process.env, request = fetch) {
  const hook = webhook(env.DISCORD_ALERT_WEBHOOK_URL);
  let scheduled,
    timer,
    running,
    nextCheck = 0,
    pausedUntil = 0;
  const endpoint = { _id: hook?.id };
  const save = (fields) =>
    Endpoint.updateOne(endpoint, { $set: fields }, { upsert: true });

  async function deliver(row, signal) {
    const message =
      row.kind === "help"
        ? await helpMessage(row)
        : row.kind === "registrations"
          ? registrationMessage(row)
          : await semesterMessage(row._id, env.CLIENT_URL, new Date());
    if (!message || (row.deadline && row.deadline <= new Date()))
      return { status: "skipped", reason: "stale" };
    signal.throwIfAborted();
    const result = await postWebhook(hook, message, request, signal);
    if (result.reason === "http-429") {
      // A webhook rate limit applies to both kinds of alerts
      pausedUntil = Date.now() + result.retryAfter;
      await save({ retryAt: new Date(pausedUntil) });
    } else if (result.status === "failed") {
      await save({ onlineUntil: null });
    }
    return result;
  }
  const worker = createDeliveryWorker(
    deliver,
    () => !!hook && Date.now() >= pausedUntil,
  );

  async function tick() {
    const day = toISTDateString();
    if (day !== scheduled) {
      await scheduleSemester(day);
      scheduled = day;
      worker.wake();
    }
    if (Date.now() < Math.max(nextCheck, pausedUntil)) return;
    const online = await verifyWebhook(hook, request);
    nextCheck = Date.now() + checkInterval;
    await save({ onlineUntil: online ? new Date(nextCheck + 60000) : null });
  }
  function run() {
    running ??= tick()
      .catch(() =>
        logger.warn("Discord reminder check failed", {
          attributes: {
            jobName: "semester",
            operation: "schedule",
            outcome: "failure",
            retryable: true,
          },
        }),
      )
      .finally(() => {
        running = null;
      });
  }

  return {
    async online() {
      return (
        !!hook &&
        !!(await Endpoint.exists({
          ...endpoint,
          onlineUntil: { $gt: new Date() },
        }))
      );
    },
    async start() {
      if (!hook || timer) return;
      const prior = await Endpoint.findById(hook.id).lean();
      pausedUntil = prior?.retryAt?.getTime() ?? 0;
      run();
      timer = setInterval(run, 30000);
      timer.unref();
      worker.start();
    },
    async stop() {
      clearInterval(timer);
      timer = null;
      await Promise.all([running, worker.stop(12000)]);
    },
  };
}
export const discordWorker = createDiscordWorker();
