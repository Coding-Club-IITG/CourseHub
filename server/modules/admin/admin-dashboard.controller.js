import {
  atomic,
  operation,
  person,
  record,
  finish,
} from "../operations/record.js";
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

const buildChildren = (depth = 8) => {
  if (depth <= 0) {
    return undefined;
  }
  const populate = {
    strictPopulate: false,
    path: "children",
    select: "-thumbnail -fileId",
  };
  const nested = buildChildren(depth - 1);

  if (nested) {
    populate.populate = nested;
  }
  return populate;
};

export async function getCourseDashboardData(req, res, next) {
  const { code } = req.params;
  const codeUpper = normalizeCourseCode(code);
  const codeRegex = getCourseCodeCaseInsensitiveRegex(codeUpper);

  const course = await CourseModel.findOne({ code: codeRegex }).populate(
    buildChildren(),
  );

  const studentCount = await User.countDocuments({
    "courses.code": { $regex: `^${codeUpper}$`, $options: "i" },
  });
  const contributions = await Contribution.find({ courseCode: codeRegex })
    .sort({ createdAt: -1 })
    .populate("files", "name size contributor isVerified");

  res.json({ course, studentCount, contributions });
}

export { handleContribution } from "../contribution/review.js";

const courseReferences = [
  "courses",
  "readOnly",
  "previousCourses",
  "previousCourses.courses",
];

// Commit each batch of references with its counts
async function updateReferences(Model, filter, op, update) {
  const rows = Model.find(filter)
    .select("_id")
    .sort({ _id: 1 })
    .lean()
    .cursor();
  const ids = [];
  async function flush() {
    await atomic(async (session) => {
      const counts = await update({ _id: { $in: ids } }, session);
      if (Object.keys(counts).length) await record(session, op, { counts });
    });
    ids.length = 0;
  }
  for await (const row of rows) {
    ids.push(row._id);
    if (ids.length === 500) await flush();
  }
  if (ids.length) await flush();
}

async function renameStudentCourses(
  codeRegex,
  course,
  op,
  codeChanged = false,
) {
  const paths = codeChanged
    ? [...courseReferences, "favourites"]
    : courseReferences;
  const filter = {
    $or: paths.map((path) => ({ [path + ".code"]: codeRegex })),
  };
  await updateReferences(User, filter, op, async (batch, session) => {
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
        { ...batch, [path + ".code"]: codeRegex },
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
  });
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
    batch: true,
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
    }
    if (previous.code !== target || previous.name !== name)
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
    return changed;
  });
  if (target !== code) {
    const filter = { courseCode: codeRegex };
    await updateReferences(Contribution, filter, op, async (batch, session) => {
      const result = await Contribution.updateMany(
        { ...batch, ...filter },
        { courseCode: target },
        { session },
      );
      return result.modifiedCount ? { submissions: result.modifiedCount } : {};
    });
  }
  await renameStudentCourses(codeRegex, course, op, target !== code);
  await finish(op);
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

  const preview = req.body?.apply !== "true";
  const summary = { preview, success: 0, failed: 0, errors: [], links: [] };
  const op = operation(person(req.admin), "Courses linked", "CSV import", {
    bulk: true,
    batch: true,
  });
  let unchanged = 0;
  for (const [rawOld, rawNew] of rows) {
    if (!rawOld || !rawNew) continue;

    if (isHeaderValue(rawOld) && isHeaderValue(rawNew)) {
      continue;
    }

    const oldCode = normalizeCourseCode(rawOld);
    const newCode = normalizeCourseCode(rawNew);

    if (!oldCode || !newCode) continue;

    try {
      const { impact, changed } = await linkCourses(
        newCode,
        oldCode,
        preview,
        op,
      );
      if (!changed) unchanged++;
      summary.links.push({ oldCode, newCode, ...impact });
      summary.success++;
    } catch (err) {
      summary.failed++;
      summary.errors.push({
        oldCode,
        newCode,
        error: publicError(err).message,
      });
    }
  }

  if (!preview)
    await finish(op, { unchanged, failed: summary.failed }, !!summary.failed);
  res.json({ summary });
}

export async function getAllPendingContributions(req, res) {
  const { items: pending, next } = await reviewPage(req);
  res.set("Cache-Control", "private, no-store").json({ pending, next });
}
