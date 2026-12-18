import { coursePattern } from "../utils/content-fields.js";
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
        maxContentLength: 32 * 1024 * 1024,
      },
    );
    if (response.status !== 200) throw new Error();
    data = response.data;
  } catch {
    throw new AppError(503, "Academic portal unavailable");
  }
  if (
    typeof data !== "string" ||
    !/<\/table\s*>\s*(?:<\/body\s*>\s*)?(?:<\/html\s*>\s*)?$/i.test(data) ||
    (data.match(/<tr\b/gi)?.length ?? 0) !==
      (data.match(/<\/tr\s*>/gi)?.length ?? 0)
  )
    throw new AppError(503, "Missing academic data");

  const students = new Map();
  try {
    for (const [roll, original] of registrationRows(data, true)) {
      if (!/^[1-9]\d{8}$/.test(roll)) throw new Error();
      const normalized = normalizeCourseCode(original);
      if (!coursePattern.test(normalized)) throw new Error();
      if (!students.has(roll)) students.set(roll, new Map());
      const courses = students.get(roll);
      if (!courses.has(normalized))
        courses.set(normalized, { original, normalized });
    }
  } catch {
    throw new AppError(503, "Invalid registration data");
  }
  if (!students.size) throw new AppError(503, "Missing academic data");
  return students;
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
  const courses = (await registrationTable(session, year, history)).get(
    String(roll),
  );
  return courses ? [...courses.values()] : [];
}
