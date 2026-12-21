import { currentStudentCount } from "../course/registrations.js";
import { courseSubmissions } from "../contribution/history.js";
import { childrenOf, openFolder } from "./course-tree.js";
import {
  atomic,
  operation,
  person,
  record,
  finish,
} from "../operations/record.js";
import { fingerprint } from "../academic/validate.js";
import { availableCode, reserveCode } from "../course/alias.js";
import { courseInput } from "../../utils/content-fields.js";
import { reviewPage } from "../contribution/queue.js";
import { importCourses } from "../course/course-import.js";
import { publicError } from "../../middleware/api-error.js";
import { linkCourses } from "../course/link.js";
import AppError from "../../utils/app-error.js";
import CourseModel, { FolderModel } from "../course/course.model.js";
import User from "../user/user.model.js";
import Contribution from "../contribution/contribution.model.js";
import {
  normalizeCourseCode,
  getCourseCodeCaseInsensitiveRegex,
} from "../../utils/course.js";

export async function uploadCourses(req, res, rows) {
  const report = await importCourses(req, rows, renameStudentCourses);
  res.set("Cache-Control", "private, no-store").json(report);
}

export async function getCourseDashboardData(req, res) {
  const code = normalizeCourseCode(req.params.code);
  const { folder, before } = req.query;
  res.set("Cache-Control", "private, no-store");
  if (folder !== undefined)
    return res.json(await openFolder(code, folder, req.query.after));
  if (before !== undefined)
    return res.json(await courseSubmissions(code, before));
  const course = await CourseModel.findOne({
    code: getCourseCodeCaseInsensitiveRegex(code),
  })
    .select("name code children")
    .lean();
  if (!course) throw new AppError(404, "Course not found");
  const [studentCount, submissions, years] = await Promise.all([
    currentStudentCount(course),
    courseSubmissions(code),
    childrenOf({ childType: "Folder", children: course.children }),
  ]);
  course.children = years;
  res.json({ course, studentCount, ...submissions });
}

export { handleContribution } from "../contribution/review.js";

const courseReferences = [
  "courses",
  "readOnly",
  "previousCourses",
  "previousCourses.courses",
];

async function renameStudentCourses(
  codeRegex,
  course,
  session,
  codeChanged = false,
) {
  const paths = codeChanged
    ? [...courseReferences, "favourites"]
    : courseReferences;
  const filter = {
    $or: paths.map((path) => ({ [path + ".code"]: codeRegex })),
  };
  const ids = await User.distinct("_id", filter).session(session);
  if (!ids.length) return {};
  const counts = {};
  for (const path of paths) {
    const nested = path === "previousCourses.courses";
    const entry = nested
      ? "previousCourses.$[term].courses.$[course]"
      : path + ".$[course]";
    const arrayFilters = [{ "course.code": codeRegex }];
    if (nested) {
      arrayFilters.push({
        "term.courses": { $elemMatch: { code: codeRegex } },
      });
    }
    const update = await User.updateMany(
      { _id: { $in: ids }, [path + ".code"]: codeRegex },
      {
        $set: {
          [entry + ".code"]: course.code,
          ...(path !== "favourites" && { [entry + ".name"]: course.name }),
        },
      },
      { session, arrayFilters },
    );
    if (update.modifiedCount)
      counts[path.replace(".", "_")] = update.modifiedCount;
  }
  return counts;
}

export async function renameCourse(req, res, next) {
  const code = normalizeCourseCode(req.params.code);
  const { name, code: target } = courseInput(
    req.body?.newCode ?? code,
    req.body?.name,
  );
  const codeRegex = getCourseCodeCaseInsensitiveRegex(code);
  if (
    target !== code &&
    (await CourseModel.exists({
      code: getCourseCodeCaseInsensitiveRegex(target),
    }))
  ) {
    return next(new AppError(400, "Course code already exists"));
  }

  const op = operation(person(req.admin), "Course renamed", target, {
    courses: [code, target],
  });
  const course = await atomic(async (session) => {
    const matches = await CourseModel.find({ code: codeRegex })
      .limit(2)
      .session(session)
      .lean();
    if (!matches.length) throw new AppError(404, "Course not found");
    if (target !== code && matches.length !== 1)
      throw new AppError(
        409,
        "Resolve ambiguous course codes before renaming.",
      );
    const previous = matches[0];
    if (target !== code) {
      await availableCode(target, previous._id, session);
      await reserveCode(code, previous._id, session);
    }
    const changed = await CourseModel.findOneAndUpdate(
      { _id: previous._id, code: previous.code },
      { name, code: target },
      { session, returnDocument: "after" },
    );
    if (!changed) throw new AppError(409, "Course changed. Try again.");
    const counts = {};
    if (target !== code) {
      const folders = await FolderModel.updateMany(
        { courses: codeRegex },
        { $set: { "courses.$[code]": target } },
        { session, arrayFilters: [{ code: codeRegex }] },
      );
      counts.folders = folders.modifiedCount;
      const submissions = await Contribution.updateMany(
        { courseCode: codeRegex },
        { courseCode: target },
        { session },
      );
      counts.submissions = submissions.modifiedCount;
    }
    if (previous.code !== target || previous.name !== name) {
      Object.assign(
        counts,
        await renameStudentCourses(
          codeRegex,
          changed,
          session,
          target !== code,
        ),
      );
      await record(
        session,
        { ...op, targetId: changed._id },
        {
          fields: {
            previousCode: previous.code,
            currentCode: target,
            ...(target !== code && { reserved: code }),
            previous: previous.name,
            current: name,
          },
          counts,
        },
      );
    }
    return changed;
  });
  res.json(course);
}

export async function linkLegacyCourse(req, res, next) {
  const { code } = req.params;
  const { legacyCode } = req.body;

  if (!legacyCode) {
    return next(new AppError(400, "Legacy course code required"));
  }

  try {
    const { course, impact } = await linkCourses(
      code,
      legacyCode,
      false,
      operation(person(req.admin), "Courses linked", code),
    );
    res.json({ message: "Legacy course linked successfully", course, impact });
  } catch (error) {
    return next(error);
  }
}

export async function bulkLinkCourses(req, res, rows) {
  const isHeaderValue = (val) => {
    if (!val) return true;
    const norm = normalizeCourseCode(val);
    const headerTerms = [
      "OLDCODE",
      "LEGACYCODE",
      "OLD",
      "LEGACY",
      "SOURCECODE",
      "SOURCE",
      "OLDCOURSECODE",
      "OLDCOURSE",
      "LEGACYCOURSECODE",
      "LEGACYCOURSE",
      "NEWCODE",
      "TARGETCODE",
      "NEW",
      "TARGET",
      "TARGETCOURSECODE",
      "NEWCOURSECODE",
      "NEWCOURSE",
      "TARGETCOURSE",
      "CODE",
      "COURSE",
    ];
    return headerTerms.includes(norm);
  };

  const revision = req.body?.revision;
  const preview =
    req.body?.apply === "false" ||
    (revision === undefined && req.body?.apply !== "true");
  if (!preview && (typeof revision !== "string" || !revision))
    throw new AppError(400, "Preview these links first");
  const accepted = [],
    errors = [];
  const targets = new Set(),
    sharedSources = new Set();
  async function previewRow([rawOld, rawNew]) {
    if (!rawOld || !rawNew || (isHeaderValue(rawOld) && isHeaderValue(rawNew)))
      return;
    const oldCode = normalizeCourseCode(rawOld);
    const newCode = normalizeCourseCode(rawNew);
    if (!oldCode || !newCode) return;
    try {
      const plan = await linkCourses(newCode, oldCode, true);
      return { oldCode, newCode, ...plan };
    } catch (err) {
      const error = publicError(err);
      if (error.status >= 500) throw err;
      return { oldCode, newCode, error: error.message };
    }
  }
  // Read a few independent previews together
  for (let i = 0; i < rows.length; i += 4) {
    const batch = await Promise.all(rows.slice(i, i + 4).map(previewRow));
    for (const row of batch) {
      if (!row) continue;
      const { oldCode, newCode, error, impact, revision, changed } = row;
      if (error) {
        errors.push(row);
        continue;
      }
      if (
        targets.has(oldCode) ||
        targets.has(newCode) ||
        (impact.emptyFolders && sharedSources.has(newCode))
      ) {
        errors.push({
          oldCode,
          newCode,
          error: "Review this pair separately after the earlier link.",
        });
        continue;
      }
      if (changed) {
        targets.add(newCode);
        if (impact.years.length) sharedSources.add(oldCode);
      }
      accepted.push({ oldCode, newCode, impact, revision });
    }
  }
  const reviewed = fingerprint([String(req.admin._id), rows, accepted, errors]);
  if (!preview && revision !== reviewed)
    throw new AppError(409, "The CSV or course data changed. Preview again.");

  const links = [];
  const op = operation(person(req.admin), "Courses linked", "CSV import", {
    bulk: true,
    batch: true,
  });
  let unchanged = 0;
  for (const { oldCode, newCode, impact, revision } of accepted) {
    if (!preview) {
      try {
        const { changed } = await linkCourses(
          newCode,
          oldCode,
          false,
          op,
          revision,
        );
        if (!changed) unchanged++;
      } catch (err) {
        errors.push({ oldCode, newCode, error: publicError(err).message });
        continue;
      }
    }
    links.push({ oldCode, newCode, ...impact });
  }
  if (!preview)
    await finish(op, { unchanged, failed: errors.length }, !!errors.length);
  const summary = {
    preview,
    ...(preview && { revision: reviewed }),
    success: links.length,
    failed: errors.length,
    errors,
    links,
  };
  res.json({ summary });
}

export async function getAllPendingContributions(req, res) {
  const { items: pending, next } = await reviewPage(req);
  res.set("Cache-Control", "private, no-store").json({ pending, next });
}
