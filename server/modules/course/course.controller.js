import { activity } from "../../utils/activity.js";
import AppError from "../../utils/app-error.js";
import CourseModel from "./course.model.js";
import logger from "../../utils/logger.js";
import { bootstrapCourseFolders } from "./course.service.js";
import {
  getCourseTitle,
  courseLabel,
  normalizeCourseCode,
  getCourseCodeCaseInsensitiveRegex,
} from "../../utils/course.js";
import { readCourse } from "./browse.js";

const createCourse = async (code, user) => {
  const normalizedCode = normalizeCourseCode(code);
  await CourseModel.create({
    code: normalizedCode,
    name: getCourseTitle(normalizedCode),
    children: [],
    books: [],
  });

  // Bootstrap folders
  await bootstrapCourseFolders(normalizedCode);

  return readCourse(normalizedCode, user);
};

export const getCourse = async (req, res, next) => {
  const { code } = req.params;
  logger.info("Course requested");

  const normalizedCode = normalizeCourseCode(code);
  if (!normalizedCode) throw new AppError(400, "Missing Course Id");
  const courseObj =
    (await readCourse(normalizedCode, req.user)) ||
    (await createCourse(normalizedCode, req.user));
  if (!courseObj) throw new AppError(500, "Failed to create course");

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
