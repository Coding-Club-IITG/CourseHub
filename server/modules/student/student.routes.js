import express from "express";
import catchAsync from "../../utils/catch-async.js";
import isAdmin from "../../middleware/is-admin.js";
import {
  listStudents,
  studentCourses,
  refreshStudentCourses,
  deleteStudent,
} from "./student.controller.js";

const router = express.Router();

router.get("/search", isAdmin, catchAsync(listStudents));
router.get("/:id/courses", isAdmin, catchAsync(studentCourses));
router.put("/refresh/:id", isAdmin, catchAsync(refreshStudentCourses));
router.delete("/:id", isAdmin, catchAsync(deleteStudent));

export default router;
