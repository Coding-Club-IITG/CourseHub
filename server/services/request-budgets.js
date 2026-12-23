import { createHash, randomUUID } from "node:crypto";
import AppError from "../utils/app-error.js";
import logger from "../utils/logger.js";

let client;

export async function startBudgets(url) {
  if (!url) return;
  const { createClient } = await import("@redis/client");
  client = createClient({
    url,
    disableOfflineQueue: true,
    socket: { connectTimeout: 2000 },
    commandOptions: { timeout: 1500, rejectInFlight: true },
  });
  let offline = false;
  client.on("error", () => {
    if (!offline) logger.warn("Request limit store unavailable");
    offline = true;
  });
  client.on("ready", () => {
    offline = false;
  });
  // An outage should only block requests that need a reservation
  void client.connect().catch(() => logger.warn("Redis connection failed"));
  return client;
}

export function stopBudgets() {
  if (client?.isOpen) client.destroy();
  client = undefined;
}

export async function budgetStatus() {
  if (!client) return "disabled";
  try {
    if (client.isReady && (await client.ping()) === "PONG") return "ready";
  } catch {
    // Readiness can fail while the client reconnects
  }
  return "unavailable";
}

// A request can span several minute windows or outlive its process
const leaseMs = 60000;
const reserve = `
local quota, active = KEYS[1], KEYS[2]
local token, limit, slots, lease = ARGV[1], tonumber(ARGV[2]), tonumber(ARGV[3]), tonumber(ARGV[4])
local t = redis.call('TIME')
local now = t[1] * 1000 + math.floor(t[2] / 1000)
redis.call('ZREMRANGEBYSCORE', active, '-inf', now)
if redis.call('ZCARD', active) >= slots then return {2} end
local window = redis.call('HGET', quota, 'window')
if limit > 0 then
  if not window then
    window = token
    redis.call('HSET', quota, 'window', window, 'count', 0)
    redis.call('PEXPIRE', quota, 60000)
  end
  if tonumber(redis.call('HGET', quota, 'count')) >= limit then
    return {math.max(1, math.ceil(redis.call('PTTL', quota) / 1000))}
  end
  redis.call('HINCRBY', quota, 'count', 1)
end
redis.call('ZADD', active, now + lease, token)
redis.call('PEXPIRE', active, lease)
return {0, window or ''}
`;

const renew = `
local active, token, lease = KEYS[1], ARGV[1], tonumber(ARGV[2])
local t = redis.call('TIME')
local now = t[1] * 1000 + math.floor(t[2] / 1000)
if tonumber(redis.call('ZSCORE', active, token) or 0) > now then
  redis.call('ZADD', active, now + lease, token)
  redis.call('PEXPIRE', active, lease)
end
return 1
`;

const release = `
local quota, active = KEYS[1], KEYS[2]
if redis.call('ZREM', active, ARGV[1]) == 1 and ARGV[2] ~= '' and
   redis.call('HGET', quota, 'window') == ARGV[2] then
  if redis.call('HINCRBY', quota, 'count', -1) == 0 then
    redis.call('DEL', quota)
  end
end
return 1
`;

export async function reserveBudget(
  name,
  identity,
  perMinute,
  concurrent,
  failuresOnly,
) {
  const digest = createHash("sha256").update(String(identity)).digest("hex");
  const prefix = "coursehub:limit:{" + name + ":" + digest + "}";
  const keys = [prefix + ":quota", prefix + ":active"];
  const token = randomUUID();
  const limit = Number.isFinite(perMinute) ? perMinute : 0;
  const store = client;
  let result;
  try {
    result = await store.eval(reserve, {
      keys,
      arguments: [token, String(limit), String(concurrent), String(leaseMs)],
    });
  } catch {
    throw new AppError(503, "Request limits unavailable");
  }
  const [retry, window] = result;
  if (retry) return { retry };
  const timer = setInterval(() => {
    void store
      .eval(renew, {
        keys: [keys[1]],
        arguments: [token, String(leaseMs)],
      })
      .catch(() => logger.warn("Request reservation renewal failed"));
  }, leaseMs / 3);
  timer.unref();
  return {
    async release(success, skipped) {
      clearInterval(timer);
      const refund = skipped || (failuresOnly && success);
      try {
        await store.eval(release, {
          keys,
          arguments: [token, refund ? window : ""],
        });
      } catch {
        // The lease expires even if the response has already been sent
        logger.warn("Request reservation release failed");
      }
    },
  };
}
