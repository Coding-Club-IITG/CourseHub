import { operation, person } from "../operations/record.js";
import isAdmin from "../../middleware/is-admin.js";
import express from "express";
import {
  getAllCourses,
  getCourse,
  isCourseUpdated,
} from "./course.controller.js";
import { provisionCourse } from "./course.service.js";
const router = express.Router();

import catchAsync from "../../utils/catch-async.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
router.post(
  "/create/:code",
  isAdmin,
  catchAsync(async (req, res) => {
    const { created, course } = await provisionCourse(
      req.params.code,
      req.body?.name,
      operation(person(req.admin), "Course created", req.params.code),
    );
    if (!created) return res.json({ message: "Course already exists" });
    return res
      .status(201)
      .json({ message: "Course created successfully", course });
  }),
);
router.get("/", isAuthenticated, catchAsync(getAllCourses));
router.get("/delete/:code", (_req, res) => res.sendStatus(410));
router.post("/isUpdated", isAuthenticated, catchAsync(isCourseUpdated));
router.get("/:code", isAuthenticated, catchAsync(getCourse));

export default router;
