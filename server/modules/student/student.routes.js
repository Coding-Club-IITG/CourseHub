import express from "express";
import catchAsync from "../../utils/catch-async.js";
import isAdmin from "../../middleware/is-admin.js";
import { budget, limited } from "../../middleware/request-limits.js";
import {
  listStudents,
  studentCourses,
  refreshRegistrations,
  refreshStudentCourses,
  deleteStudent,
} from "./student.controller.js";

const router = express.Router();
// Each individual check reads a whole term from IITG
const checkRoster = limited(
  refreshRegistrations,
  budget("registrationPortal", () => "all", 6, 2),
);

router.get("/search", isAdmin, catchAsync(listStudents));
router.get("/:id/courses", isAdmin, catchAsync(studentCourses));
router.put(
  "/refresh/:id",
  isAdmin,
  catchAsync((req, res, next) =>
    req.body?.registrations === true
      ? checkRoster(req, res, next)
      : refreshStudentCourses(req, res),
  ),
);
router.delete("/:id", isAdmin, catchAsync(deleteStudent));

export default router;
