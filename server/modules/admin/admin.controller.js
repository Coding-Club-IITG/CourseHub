import AppError from "../../utils/app-error.js";
import CourseModel from "../course/course.model.js";
import {
  normalizeCourseCode,
  getCourseCodeCaseInsensitiveRegex,
} from "../../utils/course.js";
import logger from "../../utils/logger.js";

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

async function getCourseFolder(req, res, next) {
  const code = normalizeCourseCode(req.params.code);
  if (!code) return next(new AppError(400, "invalid course code"));
  const existingCourse = await CourseModel.findOne({
    code: getCourseCodeCaseInsensitiveRegex(code),
  })
    .populate({
      path: "children",
      select: "-__v -thumbnail -fileId",
      populate: {
        path: "children",
        select: "-__v -thumbnail -fileId",
        populate: {
          strictPopulate: false,
          path: "children",
          select: "-__v -thumbnail -fileId",
          populate: {
            strictPopulate: false,
            path: "children",
            select: "-__v -thumbnail -fileId",
            populate: {
              strictPopulate: false,
              path: "children",
              select: "-__v -thumbnail -fileId",
              populate: {
                strictPopulate: false,
                path: "children",
                select: "-__v -thumbnail -fileId",
                populate: {
                  strictPopulate: false,
                  path: "children",
                  select: "-__v -thumbnail -fileId",
                  populate: {
                    strictPopulate: false,
                    path: "children",
                    select: "-__v -thumbnail -fileId",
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
  getCourseFolder,
};
