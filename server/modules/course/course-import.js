import { aliasesFor } from "./alias.js";
import { createHash } from "node:crypto";
import {
  courseCatalogue,
  getCourseTitle,
  normalizeCourseCode,
  getCourseCodeCaseInsensitiveRegex,
} from "../../utils/course.js";
import { forEachBatch } from "../../utils/for-each-batch.js";
import AppError from "../../utils/app-error.js";
import Course from "./course.model.js";
import { courseInput } from "../../utils/content-fields.js";
import { provisionCourse } from "./course.service.js";

function csvRows([header, ...rows]) {
  const fields = header.map((cell) => cell.trim().toLowerCase());
  const code = fields.indexOf("code"),
    name = fields.indexOf("name");
  if (code === -1 || name === -1 || new Set(fields).size !== fields.length)
    throw new AppError(400, "Use unique headings including code and name.");
  return rows.map((row, i) => {
    if (row.length !== fields.length)
      throw new AppError(400, "Wrong column count in row " + (i + 2));
    return [row[code], row[name]];
  });
}

export async function importCourses(
  rows,
  expected,
  refreshReferences,
  approved = "[]",
) {
  const source = rows ? csvRows(rows) : Object.entries(courseCatalogue);
  if (!source.length) throw new AppError(400, "Include at least one course.");
  const seen = new Set();
  const input = source.map(([rawCode, rawName], i) => {
    const row = i + (rows ? 2 : 1);
    let course;
    try {
      course = courseInput(rawCode, rawName);
    } catch {
      throw new AppError(400, "Invalid course in row " + row);
    }
    if (seen.has(course.code))
      throw new AppError(400, "Duplicate course code in row " + row);
    seen.add(course.code);
    return { ...course, row };
  });

  // Check for duplicate codes in the existing catalogue
  const existing = new Map();
  for (const item of await Course.find().select("code name").lean()) {
    const code = normalizeCourseCode(item.code);
    if (!seen.has(code)) continue;
    if (existing.has(code))
      throw new AppError(
        409,
        "Resolve ambiguous catalogue entries before importing.",
      );
    existing.set(code, item);
  }

  const aliases = await aliasesFor(seen);
  const missingCourses = [],
    fills = [],
    nameConflicts = [];
  let skipped = 0;
  for (const { row, code, name } of input) {
    const current = existing.get(code);
    if (!current && aliases.has(code)) {
      if (rows)
        throw new AppError(
          409,
          "Reserved code in row " + row + ". Use the current course code.",
        );
      skipped++;
      continue;
    }
    if (!current) missingCourses.push({ row, code, name });
    else if (rows && current.name !== name) {
      const effective = getCourseTitle(code, current.name);
      const change = {
        row,
        code,
        oldName: current.name,
        displayName: effective,
        csvName: name,
        id: current._id,
      };
      if (effective === "Name Unavailable" || effective === name)
        fills.push(change);
      else nameConflicts.push(change);
    } else skipped++;
  }

  // Reject a stale preview before writing any courses
  const plan = { missingCourses, fills, nameConflicts, skipped };
  const revision = createHash("sha256")
    .update(JSON.stringify(plan))
    .digest("hex");
  if (expected === undefined) return { ...plan, revision };
  if (expected !== revision)
    throw new AppError(409, "Courses changed. Preview the import again.");

  let selected;
  try {
    selected = JSON.parse(approved);
  } catch {}
  if (
    !Array.isArray(selected) ||
    !selected.every((code) => nameConflicts.some((c) => c.code === code))
  )
    throw new AppError(400, "Select the names to replace");
  const replacements = nameConflicts.filter((c) => selected.includes(c.code));
  const result = { created: [], updated: [], errors: [] };
  await forEachBatch(
    [...missingCourses, ...fills, ...replacements],
    async (course) => {
      try {
        const { code, csvName, oldName, id } = course;
        if (!id) {
          const { created } = await provisionCourse(code, course.name);
          if (!created)
            throw new AppError(409, "Course was added after preview");
          result.created.push(course);
          return;
        }
        const changed = await Course.findOneAndUpdate(
          { _id: id, name: oldName, code: existing.get(code).code },
          { $set: { name: csvName } },
          { returnDocument: "after", runValidators: true },
        );
        if (!changed) throw new AppError(409, "Course changed after preview");
        await refreshReferences(
          getCourseCodeCaseInsensitiveRegex(code),
          changed,
        );
        result.updated.push(course);
      } catch {
        result.errors.push({ course });
      }
    },
  );
  return result;
}
