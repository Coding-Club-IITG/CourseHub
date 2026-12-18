import { parentPort, workerData } from "node:worker_threads";
import { coursePattern } from "../utils/content-fields.js";
import { normalizeCourseCode, registrationRows } from "../utils/course.js";
import AppError from "../utils/app-error.js";

export function parseRegistrations(data) {
  if (
    typeof data !== "string" ||
    !/<\/table\s*>\s*(?:<\/body\s*>\s*)?(?:<\/html\s*>\s*)?$/i.test(data) ||
    (data.match(/<tr\b/gi)?.length ?? 0) !==
      (data.match(/<\/tr\s*>/gi)?.length ?? 0)
  )
    throw new AppError(503, "Missing academic data");

  const students = {};
  let size = 0;
  for (const [roll, original] of registrationRows(data, true)) {
    const code = normalizeCourseCode(original);
    if (!/^[1-9]\d{8}$/.test(roll) || !coursePattern.test(code))
      throw new Error("Invalid registration");
    const list = (students["r" + roll] ??= []);
    if (!list.includes(code)) list.push(code);
    size++;
  }
  if (!size) throw new Error("Missing data");
  for (const list of Object.values(students)) list.sort();
  return students;
}

if (workerData?.registrationPage) {
  // A compact string keeps per-row object cloning out of the serving thread.
  parentPort.postMessage(
    JSON.stringify(parseRegistrations(workerData.registrationPage)),
  );
}
