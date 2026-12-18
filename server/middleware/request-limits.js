// Process-local limits for the single application worker. Use the transport
// peer for a broad ceiling. Forwarded headers aren't trusted identities.
const peer = (req) => req.socket.remoteAddress;
const account = (req) => String((req.admin ?? req.user)._id);
const loginName = (req) => {
  const name = req.body?.userId;
  return typeof name === "string"
    ? name.slice(0, 128).trim().toLowerCase()
    : "";
};

export function budget(keyFor, perMinute, concurrent, failuresOnly = false) {
  const buckets = new Map();
  let sweepAt = 0;
  return function reserve(req) {
    const now = Date.now();
    if (now >= sweepAt) {
      for (const [key, bucket] of buckets) {
        if (!bucket.active && bucket.end <= now) buckets.delete(key);
      }
      sweepAt = now + 15000;
    }
    const key = keyFor(req);
    let bucket = buckets.get(key);
    if (!bucket) {
      if (buckets.size >= 4096) return { retry: 15 };
      bucket = { active: 0, end: 0, count: 0 };
      buckets.set(key, bucket);
    }
    if (now >= bucket.end) {
      bucket.end = now + 60000;
      bucket.count = 0;
    }
    if (bucket.active >= concurrent) return { retry: 2 };
    if (bucket.count >= perMinute)
      return { retry: Math.max(1, Math.ceil((bucket.end - now) / 1000)) };
    bucket.count++;
    bucket.active++;
    const end = bucket.end;
    return {
      release(success, skipped = false) {
        bucket.active--;
        if ((skipped || (failuresOnly && success)) && end === bucket.end)
          bucket.count--;
        if (!bucket.active && (!bucket.count || !Number.isFinite(perMinute)))
          buckets.delete(key);
      },
    };
  };
}

// Keep slots until the operation finishes, including after a disconnect.
export function limited(handler, ...policies) {
  return async (req, res, next) => {
    const slots = [];
    for (const policy of policies) {
      const slot = policy(req);
      if (slot.retry) {
        for (const reserved of slots) reserved.release(false, true);
        const message =
          policy === transferBudget
            ? "Finish an active upload before retrying"
            : "Too many requests. Try again later.";
        res.set("Retry-After", String(slot.retry));
        return res.status(429).json({ message });
      }
      slots.push(slot);
    }
    let success = false;
    try {
      await handler(req, res, next);
      success = res.headersSent && res.statusCode < 400;
    } finally {
      for (const slot of slots) slot.release(success);
    }
  };
}

export const adminPeer = budget(peer, 120, 16, true);
export const adminAttempts = budget(loginName, 10, 3, true);
export const signInStarts = budget(peer, 600, 64);
export const signInCallbacks = budget(peer, 600, 64);
export const courseRefresh = budget(account, 30, 2);
export const imports = budget(account, 20, 2);
export const sync = budget(account, 4, 1);
export const drafts = budget(account, 60, 3);
export const transferBudget = budget(account, Infinity, 2);

export const imageBatches = budget(account, 120, 4);
