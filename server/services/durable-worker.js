import { randomUUID } from "node:crypto";
import logger from "../utils/logger.js";

const leaseMs = 120_000;
export const jobFields = {
  due: { type: Date, default: Date.now, index: true },
  claim: String,
  attempts: { type: Number, default: 0 },
};

export function lease() {
  return { claim: randomUUID(), due: new Date(Date.now() + leaseMs) };
}

// A worker owns one record at a time. Each step must tolerate replay after
// a process exit. Losing the lease also loses the right to record progress.
export function createWorker(
  Model,
  perform,
  finish = (key) => Model.deleteOne(key),
) {
  let timer;
  let running;
  let active = false;
  const report = () =>
    logger.warn("Background operation deferred", {
      attributes: {
        operation: "process-job",
        outcome: "failure",
        retryable: true,
      },
    });

  async function step() {
    const row = await Model.findOneAndUpdate(
      { due: { $lte: new Date() } },
      { $set: lease(), $inc: { attempts: 1 } },
      { sort: { due: 1 }, returnDocument: "after" },
    ).lean();
    if (!row) return false;
    const key = { _id: row._id, claim: row.claim };
    const signal = AbortSignal.timeout(60_000);
    const checkpoint = async (fields) => {
      signal.throwIfAborted();
      const result = await Model.updateOne(key, { $set: fields });
      if (!result.matchedCount) throw new Error("Expired job");
      Object.assign(row, fields);
    };
    try {
      await perform(row, checkpoint, signal);
      signal.throwIfAborted();
      await finish(key, row);
    } catch {
      report();
      const delay = Math.min(3600, 2 ** Math.min(row.attempts, 12));
      await Model.updateOne(key, {
        $set: { due: new Date(Date.now() + delay * 1000) },
        $unset: { claim: 1 },
      });
    }
    return true;
  }
  function schedule(ms = 0) {
    if (!active || running) return;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      running = step();
      let more = false;
      try {
        more = await running;
      } catch {
        report();
      } finally {
        running = null;
        schedule(more ? 25 : 5000);
      }
    }, ms);
    timer.unref();
  }
  return {
    start() {
      active = true;
      schedule();
    },
    wake() {
      schedule();
    },
    async stop() {
      active = false;
      clearTimeout(timer);
      if (running) {
        let deadline;
        try {
          await Promise.race([
            running.catch(() => {}),
            new Promise((resolve) => {
              deadline = setTimeout(resolve, 1000);
            }),
          ]);
        } finally {
          clearTimeout(deadline);
        }
      }
    },
  };
}
