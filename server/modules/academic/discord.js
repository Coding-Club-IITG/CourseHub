import { model, Schema } from "mongoose";
import { indianTime, toISTDateString } from "../../config/academic.js";
import logger from "../../utils/logger.js";
import { reminderList } from "./reminders.js";

// A claim survives process restarts, including a crash after Discord accepted a message
const Delivery = model(
  "SemesterDelivery",
  new Schema(
    {
      _id: String,
      status: String,
      attemptedAt: Date,
      retryAt: Date,
    },
    { versionKey: false },
  ),
);

const checkInterval = 15 * 60_000;
const dueTime = "09:00";
export function webhook(value) {
  const match =
    /^https:\/\/discord\.com\/api\/(?:v\d+\/)?webhooks\/(\d+)\/[\w.-]+$/.exec(
      value?.trim(),
    );
  return match ? { url: match[0], id: match[1] } : null;
}

export function discordMessage(due, origin, day) {
  const lines = ["**CourseHub · " + day + " · Due today (IST)**"];
  for (const { term, id, title } of due) {
    const url = new URL("/admin/semester", origin);
    url.search = new URLSearchParams({ term, task: id });
    lines.push(`[${title}](${url}) · ${term}`);
  }
  const summary = new URL("/admin/semester", origin);
  const content = lines.join("\n");
  return {
    allowed_mentions: { parse: [] },
    content:
      content.length <= 2000
        ? content
        : `${lines[0]}\n[Review all ${due.length} tasks](${summary})`,
  };
}

export function createDiscordWorker(
  env = process.env,
  request = fetch,
  clock = () => new Date(),
) {
  const hook = webhook(env.DISCORD_ALERT_WEBHOOK_URL);
  let online = false,
    nextCheck = 0,
    finishedDay,
    timer,
    running;
  async function verify() {
    try {
      const response = await request(hook.url, {
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      });
      online = response.ok && (await response.json()).id === hook.id;
      if (!response.ok) await response.body?.cancel();
    } catch {
      online = false;
    }
    nextCheck = clock().getTime() + checkInterval;
  }
  async function tick() {
    if (!hook) return;
    if (clock().getTime() >= nextCheck) await verify();
    const now = clock(),
      day = toISTDateString(now);
    if (
      env.NODE_ENV !== "production" ||
      !online ||
      finishedDay === day ||
      now < indianTime(day, dueTime)
    )
      return;
    const prior = await Delivery.findById(day).lean();
    if (prior && prior.status !== "retry") {
      finishedDay = day;
      return;
    }
    if (prior?.retryAt > now) return;

    const { due } = await reminderList(undefined, now);
    if (!due.length) {
      finishedDay = day;
      return;
    }
    const body = JSON.stringify(discordMessage(due, env.CLIENT_URL, day));
    try {
      const claimed = await Delivery.updateOne(
        { _id: day, status: "retry", retryAt: { $lte: now } },
        { $set: { status: "sending", attemptedAt: now } },
        { upsert: !prior, writeConcern: { w: "majority" } },
      );
      if (!claimed.matchedCount && !claimed.upsertedCount) return;
    } catch (error) {
      if (error.code === 11000) return;
      throw error;
    }
    if (toISTDateString(clock()) !== day) return;
    const outcome = { status: "unconfirmed" };
    try {
      const response = await request(hook.url + "?wait=true", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) outcome.status = "sent";
      else if (response.status === 429) {
        const seconds = Number(
          response.headers.get("Retry-After") ||
            (await response.json()).retry_after,
        );
        outcome.status = "retry";
        outcome.retryAt = new Date(
          clock().getTime() +
            Math.max(60, Number.isFinite(seconds) ? seconds : 60) * 1000,
        );
      } else {
        outcome.status = "failed";
        online = false;
      }
      if (!response.bodyUsed) await response.body?.cancel();
    } catch {
      // A timeout may follow successful delivery. Don't send the message twice
      online = false;
    }
    if (outcome.status !== "sent")
      logger.warn("Semester reminder delivery " + outcome.status);
    await Delivery.updateOne(
      { _id: day, status: "sending" },
      { $set: outcome },
    );
    if (outcome.status !== "retry") finishedDay = day;
  }
  function run() {
    if (!running)
      running = tick()
        .catch(() => logger.warn("Semester reminder check failed"))
        .finally(() => {
          running = null;
        });
  }
  return {
    tick,
    online: () => online && clock().getTime() < nextCheck + 60_000,
    start() {
      if (!hook || timer) return;
      run();
      timer = setInterval(run, 30000);
      timer.unref();
    },
    async stop() {
      clearInterval(timer);
      timer = null;
      await running;
    },
  };
}
export const discordWorker = createDiscordWorker();
