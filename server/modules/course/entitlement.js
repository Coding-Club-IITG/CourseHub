import { aliasesFor, canonicalCodes } from "./alias.js";
import CourseAllotment from "./course-allotment.model.js";
import { academicTerm } from "../../config/academic.js";
import { normalizeCourseCode } from "../../utils/course.js";

// User.courses used to be editable. Authority comes from the portal's
// term records, including prior registrations, never personal shortcuts.
export async function registeredCourses(rollNumbers) {
  const rolls = [...new Set(rollNumbers.filter(Number.isSafeInteger))];
  if (!rolls.length) return new Set();
  const academic = academicTerm();
  const year = Number(academic.currentYear);
  const terms = ["Jan-May", "July-Nov"];
  const records = await CourseAllotment.find({
    rollNumber: { $in: rolls },
    $or: [
      { year: { $lt: year }, session: { $in: terms } },
      {
        year,
        session: { $in: academic.session === "Jan-May" ? ["Jan-May"] : terms },
      },
    ],
  })
    .select("courses")
    .lean();
  const codes = new Set();
  for (const row of records) {
    for (const raw of row.courses || []) {
      const code = typeof raw === "string" && normalizeCourseCode(raw);
      if (code) codes.add(code);
    }
  }
  return codes.size ? canonicalCodes(codes, await aliasesFor(codes)) : codes;
}

export function overlaps(allowed, codes) {
  for (const code of codes) if (allowed.has(code)) return true;
  return false;
}
