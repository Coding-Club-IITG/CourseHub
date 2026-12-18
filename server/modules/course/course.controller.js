import { activity } from "../../utils/activity.js";
import AppError from "../../utils/app-error.js";
import CourseModel from "./course.model.js";
import logger from "../../utils/logger.js";
import SearchResults from "../search/search.model.js";
import courselist from "./legacy-course-titles.js";
import { bootstrapCourseFolders } from "./course.service.js";
import {
  normalizeCourseCode,
  getCourseCodeCaseInsensitiveRegex,
} from "../../utils/course.js";
import { readCourse } from "./browse.js";

const createCourse = async (code, user) => {
  const normalizedCode = normalizeCourseCode(code);
  const courseLookupKey = `${normalizedCode.slice(0, 2)} ${normalizedCode.slice(-3)}`;
  await CourseModel.create({
    code: normalizedCode,
    name: courselist[courseLookupKey] || "Name Unavailable",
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
  const allCourse = await CourseModel.find().select("_id name code");

  res.json(allCourse);
};

export const isCourseUpdated = async (req, res, next) => {
  let { clientOn } = req.body;
  if (!clientOn) return next(new AppError(500, "Invalid data provided!"));
  let outdatedOnClient = [];

  const courses = req.user.courses
    .map((c) => normalizeCourseCode(c.code))
    .filter(Boolean);
  const searchResults = await SearchResults.find({
    code: { $in: courses.map(getCourseCodeCaseInsensitiveRegex) },
  });
  const availableCourses = searchResults.filter((s) => s.isAvailable === true);
  const availableCourseCodes = [
    ...new Set(
      availableCourses.map((c) => normalizeCourseCode(c.code)).filter(Boolean),
    ),
  ];
  const allOutdatedCourses = await CourseModel.find({
    $and: [
      {
        code: {
          $in: availableCourseCodes.map(getCourseCodeCaseInsensitiveRegex),
        },
      },
      {
        $or: [
          { createdAt: { $gt: clientOn } },
          { updatedAt: { $gt: clientOn } },
        ],
      },
    ],
  });

  allOutdatedCourses.map((course) => {
    outdatedOnClient.push(course.code);
  });

  if (!allOutdatedCourses.length > 0) {
    return res.json({ updated: false, subscribedCourses: req.user.courses });
  }
  return res.json({
    updated: true,
    updatedCourses: outdatedOnClient,
    subscribedCourses: req.user.courses,
  });
};
