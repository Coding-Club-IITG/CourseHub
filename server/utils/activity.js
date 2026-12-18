import { createHmac, randomBytes } from "node:crypto";
import { timeZone } from "../config/academic.js";
import { lifecycleLogger } from "./logger.js";

const clock = new Intl.DateTimeFormat("en-IN", {
  timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});
const limit = 65536;

// Distinct counts are process-local. Retain only keyed digests, rotate the
// key at local midnight and emit counts without any request dimensions.
export function activityCounters(report) {
  let hour, day, key;
  let opened = 0;
  let submissions = 0;
  const daily = new Set();
  const hourly = new Set();

  function emit(name, value, period) {
    if (value) report(name, { value, dimensions: { period } });
  }

  function rotate(now = new Date(), end = false) {
    const parts = {};
    for (const part of clock.formatToParts(now)) parts[part.type] = part.value;
    const date = [parts.year, parts.month, parts.day].join("-");
    const slot = date + "T" + parts.hour;
    if (slot !== hour || end) {
      emit("hourly_active_user", hourly.size, hour);
      emit("course_opened", opened, hour);
      emit("contribution_created", submissions, hour);
      hourly.clear();
      opened = submissions = 0;
      hour = slot;
    }
    if (date !== day || end) {
      emit("daily_active_user", daily.size, day);
      daily.clear();
      key = randomBytes(32);
      day = date;
    }
  }

  function add(set, digest, period) {
    if (set.size < limit) {
      set.add(digest);
      if (set.size === limit) emit("activity_limit_reached", 1, period);
    }
  }

  return {
    rotate,
    active(id, now) {
      rotate(now);
      const digest = createHmac("sha256", key)
        .update(String(id))
        .digest("base64url");
      add(daily, digest, day);
      add(hourly, digest, hour);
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

export const activity = activityCounters((name, details) =>
  lifecycleLogger.metric(name, details),
);
