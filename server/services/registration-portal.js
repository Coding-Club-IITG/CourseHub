import { Worker } from "node:worker_threads";
import axios from "axios";
import { academicTerm, termId } from "../config/academic.js";
import AppError from "../utils/app-error.js";

export const registrationSyncEnabled = () =>
  process.env.REGISTRATION_SYNC_ENABLED === "true";

const pending = new Map();
const limit = 32 * 1024 * 1024;

function parse(roster, term, charset, signal) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL("./registration-table.js", import.meta.url),
      {
        workerData: { roster, term, charset },
      },
    );
    const stop = () => worker.terminate();
    signal.addEventListener("abort", stop, { once: true });
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", () => {
      signal.removeEventListener("abort", stop);
      reject(new Error("Missing registration result"));
    });
  }).then(JSON.parse);
}

async function download(term) {
  const [yr, sess] = term.split("/");
  const signal = AbortSignal.timeout(45000);
  const response = await axios.post(
    "https://academic.iitg.ac.in/sso/gen/student1.jsp",
    new URLSearchParams({ yr, sess, cid: "All" }),
    {
      signal,
      maxRedirects: 0,
      maxContentLength: limit,
      responseType: "arraybuffer",
    },
  );
  const type = response.headers["content-type"] ?? "";
  const charset =
    type.match(/\bcharset\s*=\s*["']?([^"'\s;]+)/i)?.[1] ?? "utf-8";
  if (
    response.status !== 200 ||
    !/^text\/html\b/i.test(type) ||
    !/^(?:utf-?8|iso-8859-1)$/i.test(charset) ||
    !response.data.length ||
    response.data.length > limit
  )
    throw new Error();
  return parse(response.data, term, charset, signal);
}

// Share only in-flight reads for the same term and publication
export function registrationTable(term, revision) {
  if (!registrationSyncEnabled() || term !== termId(academicTerm()))
    throw new AppError(409, "Registration sync unavailable");
  const key = term + "/" + revision;
  if (!pending.has(key))
    pending.set(
      key,
      download(term)
        .catch(() => {
          // Never surface the portal response or student records
          throw new AppError(503, "Registration sync failed");
        })
        .finally(() => pending.delete(key)),
    );
  return pending.get(key);
}
