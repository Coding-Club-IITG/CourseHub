import { activity } from "../../utils/activity.js";
import AppError from "../../utils/app-error.js";
import CourseModel from "./course.model.js";
import logger from "../../utils/logger.js";
import {
  courseLabel,
  normalizeCourseCode,
  getCourseCodeCaseInsensitiveRegex,
} from "../../utils/course.js";
import { readCourse } from "./browse.js";

export const getCourse = async (req, res, next) => {
  const { code } = req.params;
  logger.info("Course requested");

  const normalizedCode = normalizeCourseCode(code);
  if (!normalizedCode || normalizedCode.length > 64)
    throw new AppError(400, "Invalid course code");
  const courseObj = await readCourse(normalizedCode, req.user);
  if (!courseObj)
    return res.set("Cache-Control", "private, no-store").json({ found: false });

  activity.courseOpened();
  res.set("Cache-Control", "private, no-store");
  return res.json({ found: true, ...courseObj });
};

export const getAllCourses = async (req, res, next) => {
  const allCourse = await CourseModel.find().select("_id name code").lean();

  res.json(allCourse.map(courseLabel));
};

export const isCourseUpdated = async (req, res, next) => {
  const clientOn = req.body?.clientOn;
  if (
    !["string", "number"].includes(typeof clientOn) ||
    !Number.isFinite(new Date(clientOn).getTime())
  )
    throw new AppError(400, "Invalid update timestamp");
  const subscribedCourses = req.user.courses;
  const codes = subscribedCourses
    .map((c) => normalizeCourseCode(c.code))
    .filter(Boolean);
  const since = new Date(clientOn);
  const changed = await CourseModel.find({
    code: { $in: codes.map(getCourseCodeCaseInsensitiveRegex) },
    $or: [{ createdAt: { $gt: since } }, { updatedAt: { $gt: since } }],
  })
    .select("code")
    .lean();
  const updatedCourses = changed.map((c) => normalizeCourseCode(c.code));
  return res.json({
    updated: updatedCourses.length > 0,
    ...(updatedCourses.length && { updatedCourses }),
    subscribedCourses,
  });
};
