import { createReadStream } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import AppError from "../utils/app-error.js";
import { transfer } from "./graph.js";

// Graph requires sequential fragments in multiples of 320 KiB, except the last.
const unit = 320 * 1024;
// The current upload ceiling fits one Graph fragment (<60 MiB).
// Send one streamed range on healthy connections. Only resume missing bytes.
const fragment = 160 * unit;
const incomplete = () =>
  new AppError(502, "Storage did not confirm the upload");

function position(data, start, end, size) {
  const ranges = data?.nextExpectedRanges;
  if (
    !Array.isArray(ranges) ||
    ranges.length !== 1 ||
    !/^\d+-$/.test(ranges[0])
  )
    throw incomplete();
  const offset = Number(ranges[0].slice(0, -1));
  if (offset < start || offset > end + 1 || offset >= size || offset % unit)
    throw incomplete();
  return offset;
}
export function completedItem(data, size) {
  if (
    !data?.file ||
    data.folder ||
    data.remoteItem ||
    data.size !== size ||
    typeof data.id !== "string" ||
    !data.id.trim()
  )
    throw incomplete();
  return data;
}

export async function uploadRanges(url, file, size, signal) {
  let start = 0,
    retries = 0;
  while (start < size) {
    const end = Math.min(size, start + fragment) - 1;
    const body = createReadStream(file, {
      start,
      end,
      highWaterMark: 2 * 1024 * 1024,
    });
    let result;
    try {
      result = await transfer(url, { body, start, end, size, signal });
    } catch (error) {
      if (
        !Number.isFinite(error.retryAfter) ||
        error.retryAfter > 15000 ||
        retries++ >= 2 ||
        signal?.aborted
      )
        throw error;
      body.destroy();
      await wait(error.retryAfter, undefined, { signal });
      // Never replay a PUT on an ambiguous outcome without querying progress.
      const status = await transfer(url, { signal });
      start = position(status.data, start, end, size);
      continue;
    } finally {
      body.destroy();
    }
    if (result.status === 202) {
      const next = position(result.data, start, end, size);
      if (next === start) throw incomplete();
      start = next;
      continue;
    }
    if (![200, 201].includes(result.status) || end + 1 !== size)
      throw incomplete();
    return completedItem(result.data, size);
  }
  throw incomplete();
}
