import isAdmin from "../../middleware/is-admin.js";
import express from "express";
import {
  getAllCourses,
  getCourse,
  isCourseUpdated,
} from "./course.controller.js";
import CourseModel from "./course.model.js";
import {
  normalizeCourseCode,
  getCourseCodeCaseInsensitiveRegex,
} from "../../utils/course.js";
import logger from "../../utils/logger.js";
const router = express.Router();

import catchAsync from "../../utils/catch-async.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
router.post("/create/:code", isAdmin, async (req, res) => {
  try {
    const { code } = req.params;
    const { name } = req.body;
    const normalizedCode = normalizeCourseCode(code);

    if (!normalizedCode) {
      return res.status(400).json({ message: "Invalid course code" });
    }

    const existingCourse = await CourseModel.findOne({
      code: getCourseCodeCaseInsensitiveRegex(normalizedCode),
    });

    if (existingCourse) {
      return res.status(200).json({ message: "Course already exists" });
    }

    const newCourse = new CourseModel({
      code: normalizedCode,
      name,
      children: [],
      metadata: {},
    });

    await newCourse.save();

    return res
      .status(201)
      .json({ message: "Course created successfully", course: newCourse });
  } catch (error) {
    logger.error("Course creation failed", {
      error,
      attributes: {
        dependency: "mongodb",
        operation: "create-course",
        outcome: "failure",
        retryable: false,
      },
    });
    res.status(500).json({ message: "Server Error" });
  }
});
router.get("/", isAuthenticated, catchAsync(getAllCourses));
router.get("/delete/:code", (_req, res) => res.sendStatus(410));
router.post("/isUpdated", isAuthenticated, catchAsync(isCourseUpdated));
router.get("/:code", isAuthenticated, catchAsync(getCourse));

export default router;
