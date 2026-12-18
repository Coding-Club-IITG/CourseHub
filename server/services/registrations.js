import { Worker } from "node:worker_threads";
import { parseRegistrations } from "./registration-data.js";
import axios from "axios";

import AppError from "../utils/app-error.js";

const pending = new Map();
const waiting = [];
let activeHistory = 0;
const maxHistory = 12;

async function historySlot(load) {
  if (activeHistory >= maxHistory)
    await new Promise((resume) => waiting.push(resume));
  else activeHistory++;
  try {
    return await load();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else activeHistory--;
  }
}

async function loadPeriod(session, year) {
  let data;
  try {
    const response = await axios.post(
      "https://academic.iitg.ac.in/sso/gen/student1.jsp",
      new URLSearchParams({
        cid: "All",
        sess: session,
        yr: String(year),
      }).toString(),
      {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        timeout: 60000,
        signal: AbortSignal.timeout(60000),
        maxRedirects: 0,
        maxContentLength: 32 * 1024 * 1024,
      },
    );
    if (response.status !== 200) throw new Error();
    data = response.data;
  } catch {
    throw new AppError(503, "Academic portal unavailable");
  }
  try {
    if (typeof data !== "string" || data.length < 128 * 1024)
      return parseRegistrations(data);
    return await largePage(data);
  } catch {
    throw new AppError(503, "Invalid or incomplete registration data");
  }
}

// Keep one large parser active to bound peak memory across cold history requests.
let parsing = Promise.resolve();
function largePage(registrationPage) {
  const parse = () =>
    new Promise((resolve, reject) => {
      const worker = new Worker(
        new URL("./registration-data.js", import.meta.url),
        { workerData: { registrationPage } },
      );
      const timeout = setTimeout(() => worker.terminate(), 60000);
      worker.once("message", (value) => {
        try {
          resolve(JSON.parse(value));
        } catch (error) {
          reject(error);
        }
      });
      worker.once("error", reject);
      worker.once("exit", () => {
        clearTimeout(timeout);
        reject(new Error("No registration result"));
      });
    });
  const result = parsing.then(parse);
  parsing = result.then(
    () => {},
    () => {},
  );
  return result;
}

// One download per active term shared by login, admin and scheduler.
export function registrationTable(session, year, history = false) {
  const key = session + "/" + year;
  let request = pending.get(key);
  if (!request) {
    const load = () => loadPeriod(session, year);
    request = (history ? historySlot(load) : load()).finally(() =>
      pending.delete(key),
    );
    pending.set(key, request);
  }
  return request;
}
export async function registrationsFor(roll, session, year, history = false) {
  const table = await registrationTable(session, year, history);
  return (table["r" + roll] ?? []).map((normalized) => ({ normalized }));
}
