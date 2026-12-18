import AppError from "../../utils/app-error.js";
import CourseModel, { FileModel, FolderModel } from "../course/course.model.js";
import SearchResults from "../search/search.model.js";
import {
  normalizeCourseCode,
  getCourseCodeCaseInsensitiveRegex,
} from "../../utils/course.js";
import logger from "../../utils/logger.js";

const buildCourseFilePrefixMatcher = (code) => ({
  $regex: `^${normalizeCourseCode(code)}\\s-\\s`,
  $options: "i",
});

async function getAdmin(req, res, next) {
  const admin = req.admin;
  if (!admin) return next(new AppError(500, "Something went wrong!"));
  return res.json({
    user: {
      userId: admin.userId,
    },
  });
}

async function getDBCourses(req, res, next) {
  const dbCourses = await CourseModel.find({});
  return res.json(dbCourses);
}

async function deleteCourseByCode(req, res, next) {
  const normalizedCode = normalizeCourseCode(req.params.code);
  if (!normalizedCode) return next(new AppError(400, "invalid course code"));
  const courseCodeRegex = getCourseCodeCaseInsensitiveRegex(normalizedCode);

  const search = await SearchResults.findOne({ code: courseCodeRegex });
  if (!search) return next(new AppError(400, "invalid course code"));
  await CourseModel.deleteOne({ code: courseCodeRegex });
  const courseFolders = await FolderModel.find({ courses: courseCodeRegex });
  for (const folder of courseFolders) {
    if (folder.courses.length > 1) {
      await FolderModel.updateOne(
        { _id: folder._id },
        { $pull: { courses: normalizedCode } },
      );
    } else {
      await FolderModel.deleteOne({ _id: folder._id });
    }
  }
  await FileModel.deleteMany({
    course: buildCourseFilePrefixMatcher(normalizedCode),
  });
  await SearchResults.updateOne(
    { code: courseCodeRegex },
    { isAvailable: false },
  );
  return res.json({ deleted: true });
}

async function getCourseFolder(req, res, next) {
  const code = normalizeCourseCode(req.params.code);
  if (!code) return next(new AppError(400, "invalid course code"));
  const existingCourse = await CourseModel.findOne({
    code: getCourseCodeCaseInsensitiveRegex(code),
  })
    .populate({
      path: "children",
      select: "-__v",
      populate: {
        path: "children",
        select: "-__v",
        populate: {
          strictPopulate: false,
          path: "children",
          select: "-__v",
          populate: {
            strictPopulate: false,
            path: "children",
            select: "-__v",
            populate: {
              strictPopulate: false,
              path: "children",
              select: "-__v",
              populate: {
                strictPopulate: false,
                path: "children",
                select: "-__v",
                populate: {
                  strictPopulate: false,
                  path: "children",
                  select: "-__v",
                  populate: {
                    strictPopulate: false,
                    path: "children",
                    select: "-__v",
                  },
                },
              },
            },
          },
        },
      },
    })
    .select("-__v");
  logger.debug("Existing course inspected", {
    attributes: {
      dependency: "mongodb",
      operation: "inspect-course",
      outcome: "success",
    },
  });
  if (!existingCourse) return next(new AppError(404, "Course not found"));
  return res.json(existingCourse);
}
export default {
  getAdmin,
  getDBCourses,
  deleteCourseByCode,
  getCourseFolder,
};
