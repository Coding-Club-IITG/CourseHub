import { createHmac, randomBytes } from "node:crypto";
import logger from "../utils/logger.js";

const prefix = "coursehub:activity:";
const dayKey = `
redis.call('SET', KEYS[1], ARGV[1], 'NX', 'PXAT', ARGV[2])
return redis.call('GET', KEYS[1])
`;

// Only the insertion that reaches the cap should raise a warning
const record = `
local limit = tonumber(ARGV[2])
local function add(key, deadline)
  local count = redis.call('SCARD', key)
  if count >= limit then return 0 end
  if redis.call('SADD', key, ARGV[1]) == 0 then return 0 end
  if count == 0 then redis.call('PEXPIREAT', key, deadline) end
  if count + 1 == limit then return 1 end
  return 0
end
return {add(KEYS[1], ARGV[3]), add(KEYS[2], ARGV[4])}
`;

// Claim before exporting because Ops assigns a new event ID on every call
const claim = `
local count = redis.call('SCARD', KEYS[1])
if count == 0 then return 0 end
if not redis.call('SET', KEYS[2], '1', 'NX', 'EX', 86400) then return 0 end
redis.call('UNLINK', KEYS[1])
return count
`;

export function sharedActivity(redis, emit, limit) {
  const pending = new Set();
  let current,
    nextWarning = 0;
  let reportedHour, reportedDay;

  function reset() {
    current = reportedHour = reportedDay = undefined;
  }
  redis.on("ready", reset);

  function warn() {
    if (Date.now() < nextWarning) return;
    nextWarning = Date.now() + 60000;
    logger.warn("Activity reporting interrupted", {
      attributes: { operation: "activity", dependency: "redis" },
    });
  }

  function track(task) {
    pending.add(task);
    void task.catch(warn).finally(() => pending.delete(task));
  }

  async function recordAccount(id, period) {
    const { hour, day, midnight, hourEnd } = period;
    if (current?.day !== day) {
      const key = redis.eval(dayKey, {
        keys: [prefix + day + ":key"],
        arguments: [randomBytes(32).toString("base64url"), String(midnight)],
      });
      current = { day, key };
      void key.catch(() => {
        if (current?.key === key) current = undefined;
      });
    }
    if (current.hour !== hour) {
      current.hour = hour;
      current.seen = new Set();
    }
    const { seen, key } = current;
    const secret = await key;
    const digest = createHmac("sha256", secret)
      .update(String(id))
      .digest("base64url");
    if (seen.size >= limit || seen.has(digest)) return;
    seen.add(digest);
    try {
      const [hourFull, dayFull] = await redis.eval(record, {
        keys: [prefix + hour, prefix + day],
        arguments: [
          digest,
          String(limit),
          String(hourEnd + 3600000),
          String(midnight + 86400000),
        ],
      });
      if (hourFull) emit("activity_limit_reached", 1, hour);
      if (dayFull) emit("activity_limit_reached", 1, day);
    } catch (error) {
      seen.delete(digest);
      throw error;
    }
  }

  async function publish(name, period) {
    const key = prefix + period;
    const count = await redis.eval(claim, {
      keys: [key, key + ":sent"],
      arguments: [],
    });
    if (count) emit(name, count, period);
  }

  return {
    active(id, period) {
      if (!redis.isReady) return;
      if (pending.size >= 128) return warn();
      track(recordAccount(id, period));
    },
    report(hour, day) {
      // Drop closed periods even if no one visits again
      if (current?.day <= day) current = undefined;
      else if (current?.hour <= hour) current.seen.clear();
      if (!redis.isReady) return;
      if (reportedHour !== hour)
        track(
          publish("hourly_active_user", hour).then(() => {
            reportedHour = hour;
          }),
        );
      if (reportedDay !== day)
        track(
          publish("daily_active_user", day).then(() => {
            reportedDay = day;
          }),
        );
    },
    async stop() {
      redis.off("ready", reset);
      reset();
      let deadline;
      await Promise.race([
        Promise.allSettled(pending),
        new Promise((resolve) => {
          deadline = setTimeout(resolve, 2000);
        }),
      ]);
      clearTimeout(deadline);
    },
  };
}
