import {
  atomic,
  operation,
  person,
  finish,
  record,
} from "../operations/record.js";
import { aliasesFor } from "./alias.js";
import { academicTerm } from "../../config/academic.js";
import {
  check,
  checkSource,
  fingerprint,
  importOptions,
} from "../academic/validate.js";
import { Catalogue, publication, publish, stale } from "../academic/store.js";
import { refreshAcademicData } from "../academic/calendar.js";
import {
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

function parseCourses(rows) {
  const source = csvRows(rows);
  check(source.length, "Include at least one course.");
  const seen = new Set();
  return source.map(([rawCode, rawName], i) => {
    const row = i + 2;
    let course;
    try {
      course = courseInput(rawCode, rawName);
    } catch {
      throw new AppError(400, "Invalid course in row " + row);
    }
    check(
      !/^name unavailable$/i.test(course.name) &&
        !course.name.includes("\ufffd"),
      "Check the name in row " + row,
    );
    check(!seen.has(course.code), "Duplicate course code in row " + row);
    seen.add(course.code);
    return { ...course, row };
  });
}

async function liveCourses(codes) {
  const existing = new Map();
  for (const item of await Course.find().select("code name").lean()) {
    const code = normalizeCourseCode(item.code);
    if (!codes.has(code)) continue;
    check(
      !existing.has(code),
      "Resolve duplicate courses for " + code + " before importing.",
      409,
    );
    existing.set(code, item);
  }
  return existing;
}

function planImport(input, options, names, existing, aliases) {
  const additions = [],
    referenceConflicts = [],
    missingCourses = [],
    fills = [],
    nameConflicts = [];
  for (const item of input) {
    const { code, name, row } = item;
    if (options.references) {
      const previous = names.get(code);
      if (!previous) additions.push(item);
      else if (previous !== name)
        referenceConflicts.push({ ...item, previous });
    }
    const current = existing?.get(code);
    if (!current) {
      if (options.create) {
        check(
          !aliases.has(code),
          "Reserved code in row " + row + ". Use the current course code.",
          409,
        );
        missingCourses.push(item);
      }
    } else if (options.rename && current.name !== name) {
      const previous = getCourseTitle(code, current.name, names);
      const change = {
        ...item,
        previous,
        oldName: current.name,
        id: current._id,
      };
      if (previous === "Name Unavailable" || previous === name)
        fills.push(change);
      else nameConflicts.push(change);
    }
  }
  return {
    additions,
    referenceConflicts,
    missingCourses,
    fills,
    nameConflicts,
    referenceCount: names.size,
  };
}

function approvedChanges(conflicts, selected = []) {
  check(Array.isArray(selected), "Check the selected names.");
  const rows = new Set(selected);
  const changes = conflicts.filter((item) => rows.has(item.row));
  check(
    changes.length === selected.length,
    "Select only names shown in the preview.",
  );
  return changes;
}

export async function importCourses(req, rows, refreshReferences) {
  const options = importOptions(req);
  const {
    references,
    create,
    rename,
    source,
    asOf,
    revision: expected,
  } = options;
  const modes = [references, create, rename];
  check(
    modes.every((value) => typeof value === "boolean") && modes.some(Boolean),
    "Choose what to import.",
  );
  if (references) checkSource(options);
  const input = parseCourses(rows);
  const codes = new Set(input.map((item) => item.code));
  const [old, existing, aliases] = await Promise.all([
    Catalogue.findById("titles").select("current version meta").lean(),
    create || rename ? liveCourses(codes) : null,
    create ? aliasesFor(codes) : null,
  ]);
  const names = new Map(old?.current?.names ?? []);
  const plan = planImport(input, options, names, existing, aliases);
  const year = create ? academicTerm().currentYear : null;
  const revision = fingerprint([
    String(req.admin._id),
    modes,
    year,
    source,
    asOf,
    old?.version,
    input,
    plan,
  ]);
  if (expected === undefined) return { ...plan, revision };
  if (expected !== revision) throw stale();

  // Check both sets of approvals before changing either list
  const referencesToSave = [
    ...plan.additions,
    ...approvedChanges(plan.referenceConflicts, options.approvedReferences),
  ];
  const coursesToSave = [
    ...plan.missingCourses,
    ...plan.fills,
    ...approvedChanges(plan.nameConflicts, options.approvedCourses),
  ];
  const op = operation(person(req.admin), "Courses imported", "Course import", {
    batch: true,
    bulk: true,
  });
  if (referencesToSave.length) {
    for (const { code, name } of referencesToSave) names.set(code, name);
    await atomic(async (session) => {
      await publish(
        Catalogue,
        "titles",
        old,
        { names: [...names] },
        publication(req, "titles", {
          source,
          asOf,
          revision,
          count: names.size,
        }),
        session,
      );
      await record(session, op, {
        counts: { references: referencesToSave.length },
      });
    });
    await refreshAcademicData();
  }
  const result = {
    references: referencesToSave.length,
    referenceCount: names.size,
    created: 0,
    updated: 0,
    errors: [],
  };
  const fills = new Set(plan.fills.map((r) => r.row));
  await forEachBatch(
    coursesToSave,
    async ({ row, code, name, oldName, id }) => {
      try {
        if (!id) {
          const { created } = await provisionCourse(code, name, op, year);
          if (!created) throw stale();
          result.created++;
          return;
        }
        const changed = await atomic(async (session) => {
          const course = await Course.findOneAndUpdate(
            { _id: id, name: oldName, code: existing.get(code).code },
            { $set: { name } },
            { session, returnDocument: "after", runValidators: true },
          );
          if (!course) throw stale();
          await record(session, op, {
            counts: { [fills.has(row) ? "filled" : "renamed"]: 1 },
          });
          return course;
        });
        await refreshReferences(
          getCourseCodeCaseInsensitiveRegex(code),
          changed,
          op,
        );
        result.updated++;
      } catch {
        result.errors.push({ row, code });
      }
    },
  );
  await finish(
    op,
    {
      failed: result.errors.length,
      skipped:
        plan.nameConflicts.length +
        plan.referenceConflicts.length -
        (options.approvedReferences?.length ?? 0) -
        (options.approvedCourses?.length ?? 0),
    },
    !!result.errors.length,
  );
  return result;
}
