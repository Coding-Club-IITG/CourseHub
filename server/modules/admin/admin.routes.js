import express from "express";
import catchAsync from "../../utils/catch-async.js";
import adminController from "./admin.controller.js";
import { previewDeletion, deleteNode } from "../folder/removal.js";
import isAdmin from "../../middleware/is-admin.js";
import multer from "multer";
import { adminLogin, adminLogout } from "./auth.controller.js";
import {
  uploadCourses,
  renameCourse,
  deleteCourse,
  linkLegacyCourse,
  bulkLinkCourses,
  syncCoursesCacheController,
} from "./admin-dashboard.controller.js";
import {
  getCourseDashboardData,
  handleContribution,
} from "./admin-dashboard.controller.js";
import { getAllPendingContributions } from "./admin-dashboard.controller.js";
const router = express.Router();
const upload = multer({ dest: "uploads/" });

// Admin auth
router.post("/auth/login", catchAsync(adminLogin));
router.post("/auth/logout", catchAsync(adminLogout));

router.get(
  "/course/:code/dashboard",
  isAdmin,
  catchAsync(getCourseDashboardData),
);
router.post("/contribution/action", isAdmin, catchAsync(handleContribution));
router.get("/node/:type/:id", isAdmin, catchAsync(previewDeletion));
router.delete("/node/:type/:id", isAdmin, catchAsync(deleteNode));
router.get("/", isAdmin, catchAsync(adminController.getAdmin));
router.get(
  [
    "/onedrivecourses",
    "/contribution/visit/:folderName",
    "/contribution/id/:folderName",
  ],
  (_req, res) => res.sendStatus(410),
);
router.get("/dbcourses", isAdmin, catchAsync(adminController.getDBCourses));
router.get(
  "/course/:code",
  isAdmin,
  catchAsync(adminController.getCourseFolder),
);
router.get(
  "/contribution/pending",
  isAdmin,
  catchAsync(getAllPendingContributions),
);

router.post("/courses/upload", isAdmin, upload.single("file"), uploadCourses);
router.post(
  "/courses/bulk-link",
  isAdmin,
  upload.single("file"),
  bulkLinkCourses,
);
router.patch("/course/:code", isAdmin, renameCourse);
router.post("/course/:code/link", isAdmin, linkLegacyCourse);
router.delete("/course/:code/delete", isAdmin, catchAsync(deleteCourse));
router.post(
  "/sync-courses-cache",
  isAdmin,
  catchAsync(syncCoursesCacheController),
);

export default router;
