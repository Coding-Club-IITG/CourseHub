import axios from "axios";
import { normalizeCourseCode, registrationRows } from "../utils/course.js";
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
      },
    );
    data = response.data;
  } catch {
    throw new AppError(503, "Academic portal unavailable");
  }
  if (!data || typeof data !== "string")
    throw new AppError(503, "Missing academic data");

  const students = new Map();
  for (const [roll, original] of registrationRows(data)) {
    if (!/^[1-9]\d{8}$/.test(roll)) continue;
    const normalized = normalizeCourseCode(original);
    if (!normalized) continue;
    if (!students.has(roll)) students.set(roll, new Map());
    const courses = students.get(roll);
    if (!courses.has(normalized))
      courses.set(normalized, { original, normalized });
  }
  if (!students.size) throw new AppError(503, "Missing academic data");
  return students;
}

// Share only work in progress. The verified MongoDB records remain the
// persistent cache. No caller receives another student's registration map.
export async function registrationsFor(roll, session, year, history = false) {
  const key = session + "/" + year;
  let request = pending.get(key);
  if (!request) {
    const load = () => loadPeriod(session, year);
    request = (history ? historySlot(load) : load()).finally(() =>
      pending.delete(key),
    );
    pending.set(key, request);
  }
  const courses = (await request).get(String(roll));
  return courses ? [...courses.values()] : [];
}
