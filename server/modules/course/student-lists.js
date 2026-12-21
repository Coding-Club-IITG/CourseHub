import {
  academicTerm,
  termId,
  activeEdition,
  historyEdition,
  semesterFor,
  currentSemester,
  sessions,
} from "../../config/academic.js";
import { recordsFor } from "./registrations.js";
import {
  registeredCatalogue,
  resolveCourseNames,
} from "./registered-catalogue.js";
import User from "../user/user.model.js";
import {
  normalizeCourseCode,
  getCourseCodeCaseInsensitiveRegex,
} from "../../utils/course.js";
import AppError from "../../utils/app-error.js";

async function refresh(roll, history) {
  const started = new Date(),
    term = academicTerm(started),
    id = termId(term);
  const revision = history ? historyEdition(term) : activeEdition(term);
  const query = history
    ? { year: { $lte: Number(term.currentYear) }, session: { $in: sessions } }
    : { year: Number(term.currentYear), session: term.session };
  const rows = (await recordsFor([roll], query)).filter(
    (row) => !history || termId(row) < id,
  );
  const ids = new Set(rows.flatMap((row) => row.courses));
  const index = await registeredCatalogue(ids);
  const names = (row) =>
    resolveCourseNames(row.courses, index).map((course) => {
      const assignments = (row.assignments ?? []).filter(
        ([code]) =>
          normalizeCourseCode(
            index.aliases.get(normalizeCourseCode(code))?.code ?? code,
          ) === course.code,
      );
      return assignments.length === 1
        ? { ...course, offeringId: assignments[0][1] }
        : course;
    });
  const courses = history
    ? rows
        .map((row) => ({
          semester: semesterFor(roll, row.year, row.session),
          year: row.year,
          term: termId(row),
          courses: names(row),
        }))
        .sort((a, b) => a.term.localeCompare(b.term))
    : rows.length
      ? names(rows[0])
      : [];
  if (
    termId(academicTerm()) !== id ||
    revision !== (history ? historyEdition(term) : activeEdition(term))
  )
    throw new AppError(409, "Registrations changed. Reload your dashboard.");
  const update = history
    ? {
        previousCourses: courses,
        previousCoursesSyncedAt: started,
        historyTerm: id,
        historyEdition: revision,
      }
    : {
        courses,
        semester: currentSemester(roll, term),
        currentCoursesSyncedAt: started,
        currentTerm: id,
        currentEdition: revision,
        refreshCoursesRequested: false,
      };
  const stamp = history ? "previousCoursesSyncedAt" : "currentCoursesSyncedAt";
  const registered = history
    ? courses.flatMap((term) => term.courses)
    : courses;
  const codes = [...new Set(registered.map((c) => c.code))].map(
    getCourseCodeCaseInsensitiveRegex,
  );
  const result = await User.updateOne(
    {
      rollNumber: roll,
      $or: [{ [stamp]: null }, { [stamp]: { $lte: started } }],
    },
    {
      $set: update,
      ...(codes.length && { $pull: { readOnly: { code: { $in: codes } } } }),
    },
  );
  if (!result.matchedCount)
    throw new AppError(409, "Course list changed. Reload your dashboard.");
  return courses;
}
export const fetchCourses = (roll) => refresh(Number(roll), false);
export const fetchPreviousCourses = (roll) => refresh(Number(roll), true);
