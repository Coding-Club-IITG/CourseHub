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
import { runSync } from "../../scripts/sync-courses-cache.js";

export async function uploadCourses(req, res, rows) {
  const report = await importCourses(
    rows,
    req.body?.revision,
    renameStudentCourses,
  );
  return res.json(report);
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

async function renameStudentCourses(codeRegex, course) {
  const students = User.find({
    $or: courseReferences.map((path) => ({ [path + ".code"]: codeRegex })),
  })
    .select("_id")
    .sort({ _id: 1 })
    .lean()
    .cursor();

  // Keep unrelated user data and concurrent changes to other courses intact.
  const batch = [];
  async function flush() {
    const ids = batch.map((user) => user._id);
    for (const path of courseReferences) {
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
      await User.updateMany(
        { _id: { $in: ids }, [path + ".code"]: codeRegex },
        {
          $set: {
            [entry + ".code"]: course.code,
            [entry + ".name"]: course.name,
          },
        },
        { arrayFilters },
      );
    }
    // These references are already current. Clearing the student's
    // sign-in marker here would terminate the next profile request.
    batch.length = 0;
  }

  for await (const student of students) {
    batch.push(student);
    if (batch.length === 500) await flush();
  }
  if (batch.length) await flush();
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

  if (target !== code) {
    const matches = await CourseModel.find({ code: codeRegex })
      .select("_id")
      .limit(2)
      .lean();
    if (!matches.length) throw new AppError(404, "Course not found");
    if (matches.length !== 1)
      throw new AppError(
        409,
        "Resolve ambiguous course codes before renaming.",
      );
    const id = matches[0]._id;
    await availableCode(target, id);
    await reserveCode(code, id);
  }
  const course = await CourseModel.findOneAndUpdate(
    { code: codeRegex },
    { name, code: target },
    { returnDocument: "after" },
  );
  if (!course) return next(new AppError(404, "Course not found"));

  if (target !== code) {
    await FolderModel.updateMany(
      { courses: codeRegex },
      { $set: { "courses.$[code]": target } },
      { arrayFilters: [{ code: codeRegex }] },
    );
    await User.updateMany(
      { "favourites.code": codeRegex },
      { $set: { "favourites.$[f].code": target } },
      { arrayFilters: [{ "f.code": codeRegex }] },
    );
    await Contribution.updateMany(
      { courseCode: codeRegex },
      { courseCode: target },
    );
  }
  await renameStudentCourses(codeRegex, course);
  res.json(course);
}

export async function linkLegacyCourse(req, res, next) {
  const { code } = req.params;
  const { legacyCode } = req.body;

  if (!legacyCode) {
    return next(new AppError(400, "Legacy course code required"));
  }

  try {
    const { course, impact } = await linkCourses(code, legacyCode);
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
  for (const [rawOld, rawNew] of rows) {
    if (!rawOld || !rawNew) continue;

    if (isHeaderValue(rawOld) && isHeaderValue(rawNew)) {
      continue;
    }

    const oldCode = normalizeCourseCode(rawOld);
    const newCode = normalizeCourseCode(rawNew);

    if (!oldCode || !newCode) continue;

    try {
      const { impact } = await linkCourses(newCode, oldCode, preview);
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

  res.json({ summary });
}

export async function syncCoursesCacheController(req, res, next) {
  try {
    const published = await runSync();
    res.json({
      published,
      success: true,
      message: "Course cache synchronized successfully.",
    });
  } catch {
    next(new AppError(502, "Course sync unavailable"));
  }
}

export async function getAllPendingContributions(req, res) {
  const { items: pending, next } = await reviewPage(req);
  res.set("Cache-Control", "private, no-store").json({ pending, next });
}
