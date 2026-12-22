// See docs/semester.md#add-missing-year-folders
import "dotenv/config";
import { parseArgs } from "node:util";
import mongoose from "mongoose";
import {
  academicTerm,
  sessions,
  termId,
  yearChoices,
} from "../config/academic.js";
import { databaseTarget } from "../config/database-target.js";
import { aliasesFor, canonicalCodes } from "../modules/course/alias.js";
import CourseAllotment, {
  rosterCollation,
} from "../modules/course/course-allotment.model.js";
import Course from "../modules/course/course.model.js";
import { Edition } from "../modules/course/registrations.js";
import { addYear } from "../modules/folder/edits.js";
import {
  courseCode,
  coursePattern,
  folderName,
} from "../utils/content-fields.js";
import { normalizeCourseCode } from "../utils/course.js";

const usage = `node --env-file=server/.env server/scripts/populate-empty-courses.js [--year YYYY] [--course CODE] [--dry-run | --apply]
Preview missing folders for existing courses with registrations in each year.
Defaults to the current and previous year. Repeat --year or --course to narrow the selection.
Only --apply writes changes.`;

export function options(args, currentYear = academicTerm().currentYear) {
  const { values } = parseArgs({
    args,
    options: {
      year: { type: "string", multiple: true },
      course: { type: "string", multiple: true },
      "dry-run": { type: "boolean" },
      apply: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.apply && values["dry-run"]) throw new Error("Conflicting modes");
  const years = values.year ?? yearChoices(currentYear).slice(0, 2);
  if (years.some((year) => !/^[1-9]\d{3}$/.test(year)))
    throw new Error("Invalid year");
  return {
    years: [...new Set(years.map(Number))],
    courses: new Set(values.course?.map(courseCode)),
    apply: !!values.apply,
    help: !!values.help,
  };
}

// An edition replaces a student's legacy list for one term, even when empty
export function registeredYears(legacy, editions, aliases) {
  const terms = new Map(editions.map((row) => [termId(row), row.students]));
  const years = new Map();
  function include(year, codes) {
    if (!years.has(year)) years.set(year, new Set());
    for (const code of codes) years.get(year).add(normalizeCourseCode(code));
  }
  for (const row of legacy) {
    if (terms.get(termId(row))?.["r" + row.rollNumber] == null)
      include(row.year, row.courses);
  }
  for (const row of editions)
    for (const list of Object.values(row.students ?? {}))
      include(row.year, list);
  for (const [year, codes] of years)
    years.set(year, canonicalCodes(codes, aliases));
  return years;
}

function existingYears(course, code) {
  if (!Array.isArray(course.children)) return null;
  const names = new Set();
  for (const root of course.children) {
    if (
      root?.childType !== "Folder" ||
      !Array.isArray(root.courses) ||
      !root.courses.some((key) => normalizeCourseCode(key) === code)
    )
      return null;
    let name;
    try {
      name = folderName(root.name);
    } catch {
      return null;
    }
    if (names.has(name)) return null;
    names.add(name);
  }
  return names;
}

export async function planYears({ years, courses }) {
  const filter = { year: { $in: years }, session: { $in: sessions } };
  const [legacy, editions, aliases] = await Promise.all([
    CourseAllotment.find(filter)
      .select("year session rollNumber courses")
      .lean(),
    Edition.find(filter).select("year session students").lean(),
    aliasesFor(),
  ]);
  const registered = registeredYears(legacy, editions, aliases);
  const selected = courses.size
    ? courses
    : new Set([...registered.values()].flatMap((codes) => [...codes]));
  const rows = await Course.find({ code: { $in: [...selected] } })
    .collation(rosterCollation)
    .select("code children")
    .populate({
      path: "children",
      select: "name courses childType",
      retainNullValues: true,
    })
    .lean();
  return missingYears(rows, selected, years, registered);
}

export function missingYears(rows, selected, years, registered) {
  // addYear looks up a course case-insensitively
  const byCode = new Map();
  for (const row of rows) {
    const key = normalizeCourseCode(row.code);
    byCode.set(key, byCode.has(key) ? null : row);
  }
  const missing = [],
    skipped = [];
  for (const code of [...selected].sort()) {
    const course = byCode.get(code);
    const eligible = years.filter((year) => registered.get(year)?.has(code));
    if (!coursePattern.test(code)) {
      skipped.push("Invalid registered code");
      continue;
    }
    if (course === null) {
      skipped.push(code + " (ambiguous course code)");
      continue;
    }
    if (!course || !eligible.length) {
      const reason = course
        ? "no registration in selected years"
        : "course missing";
      skipped.push(`${code} (${reason})`);
      continue;
    }
    const present = existingYears(course, code);
    if (!present) {
      skipped.push(code + " (check year folders)");
      continue;
    }
    for (const year of eligible)
      if (!present.has(String(year)))
        missing.push({ course: code, name: String(year) });
  }
  return { missing, skipped };
}

const actor = {
  id: "populate-empty-courses",
  name: "Course folder maintenance",
  role: "System",
};

async function main() {
  let config;
  try {
    config = options(process.argv.slice(2));
  } catch {
    console.error("Invalid options.\n" + usage);
    process.exitCode = 1;
    return;
  }
  if (config.help) return console.log(usage);

  let current,
    created = 0;
  try {
    await mongoose.connect(databaseTarget(), {
      autoCreate: false,
      autoIndex: false,
      serverSelectionTimeoutMS: 5000,
    });
    const { missing, skipped } = await planYears(config);
    console.log(config.apply ? "Apply" : "Preview", config.years.join(", "));
    for (const reason of skipped) console.log("Skipped", reason);
    for (const row of missing) console.log("Missing", row.course, row.name);
    console.log(
      "Missing years",
      missing.length,
      "Skipped courses",
      skipped.length,
    );
    if (!config.apply) return;
    for (const row of missing) {
      current = row;
      await addYear(row, actor);
      created++;
    }
    console.log("Created years", created);
  } catch {
    console.error(
      current
        ? `Stopped at ${current.course} ${current.name} after creating ${created} years. Check the course and replica set, then preview again.`
        : "Preview failed. Check MONGO_URI and the registration and course data.",
    );
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

if (import.meta.main) await main();
