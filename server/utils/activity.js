import { createHmac, randomBytes } from "node:crypto";
import { indianTime, timeZone } from "../config/academic.js";
import { sharedActivity } from "../services/activity-store.js";
import { lifecycleLogger, telemetryEnabled } from "./logger.js";

const clock = new Intl.DateTimeFormat("en-IN", {
  timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});
const limit = 65536;
const hourMs = 3600000;
const dayMs = 24 * hourMs;

function periodAt(now) {
  const parts = {};
  for (const part of clock.formatToParts(now)) parts[part.type] = part.value;
  const day = [parts.year, parts.month, parts.day].join("-");
  const start = +indianTime(day);
  return {
    day,
    hour: day + "T" + parts.hour,
    hourEnd: start + (Number(parts.hour) + 1) * hourMs,
    midnight: start + dayMs,
  };
}

export function activityCounters(report) {
  let period, key, shared;
  let opened = 0;
  let submissions = 0;
  const daily = new Set();
  const hourly = new Set();

  function emit(name, value, interval) {
    if (value) report(name, { value, dimensions: { period: interval } });
  }

  function rotate(now = new Date(), end = false) {
    if (
      !end &&
      period &&
      now < period.hourEnd &&
      now >= period.hourEnd - hourMs
    )
      return;
    const next = periodAt(now);
    if (period) {
      emit("hourly_active_user", hourly.size, period.hour);
      emit("course_opened", opened, period.hour);
      emit("contribution_created", submissions, period.hour);
      hourly.clear();
      opened = submissions = 0;
    }
    if (next.day !== period?.day || end) {
      if (period) emit("daily_active_user", daily.size, period.day);
      daily.clear();
      if (!shared) key = randomBytes(32);
    }
    period = next;
  }

  function add(set, digest, interval) {
    if (set.size < limit) {
      set.add(digest);
      if (set.size === limit) emit("activity_limit_reached", 1, interval);
    }
  }

  return {
    start(redis) {
      if (redis) shared = sharedActivity(redis, emit, limit);
    },
    tick(now = new Date()) {
      rotate(now);
      if (!shared) return;
      // Give writes in flight at the boundary time to finish
      const closed = +now - 5000;
      shared.report(
        periodAt(closed - hourMs).hour,
        periodAt(closed - dayMs).day,
      );
    },
    async stop() {
      rotate(new Date(), true);
      await shared?.stop();
    },
    rotate,
    active(id, now) {
      rotate(now);
      if (shared) return shared.active(id, period);
      const digest = createHmac("sha256", key)
        .update(String(id))
        .digest("base64url");
      add(daily, digest, period.day);
      add(hourly, digest, period.hour);
    },
    courseOpened(now) {
      rotate(now);
      opened++;
    },
    contributed(now) {
      rotate(now);
      submissions++;
    },
  };
}

export const activity = telemetryEnabled
  ? activityCounters(lifecycleLogger.metric)
  : { active() {}, courseOpened() {}, contributed() {} };

// Only opt in routes initiated by students and BRs, after a successful response
export function trackActivity(req, res, next) {
  if (telemetryEnabled && req.method !== "HEAD") {
    res.once("finish", () => {
      const status = res.statusCode;
      if (
        req.user?._id &&
        !req.admin &&
        ((status >= 200 && status < 300) || status === 302)
      )
        activity.active(req.user._id);
    });
  }
  next?.();
}
