import { retireCourse, previewRetirement } from "../course/retirement.js";
import { mountDelivery } from "../file/delivery.js";
import {
  limited,
  adminPeer,
  adminAttempts,
  imports,
} from "../../middleware/request-limits.js";
import express from "express";
import catchAsync from "../../utils/catch-async.js";
import adminController from "./admin.controller.js";
import { previewDeletion, deleteNode } from "../folder/removal.js";
import isAdmin from "../../middleware/is-admin.js";
import { csvUpload } from "../../middleware/csv.js";
import { adminLogin, adminLogout } from "./auth.controller.js";
import {
  uploadCourses,
  renameCourse,
  linkLegacyCourse,
  bulkLinkCourses,
} from "./admin-dashboard.controller.js";
import {
  getCourseDashboardData,
  handleContribution,
} from "./admin-dashboard.controller.js";
import { getAllPendingContributions } from "./admin-dashboard.controller.js";
import { overview, upload, stagePart, action } from "../academic/imports.js";
const router = express.Router();
router.get("/semester", isAdmin, catchAsync(overview));
router.post("/semester", isAdmin, limited(action, imports));
router.post("/semester/upload", isAdmin, limited(csvUpload(upload), imports));
router.post("/semester/part", isAdmin, limited(csvUpload(stagePart), imports));

router.post("/auth/login", limited(adminLogin, adminPeer, adminAttempts));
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

router.post(
  "/courses/upload",
  isAdmin,
  limited(csvUpload(uploadCourses), imports),
);
router.post(
  "/courses/catalogue",
  isAdmin,
  limited((req, res) => uploadCourses(req, res, null), imports),
);
router.post(
  "/courses/bulk-link",
  isAdmin,
  limited(csvUpload(bulkLinkCourses), imports),
);
router.patch("/course/:code", isAdmin, renameCourse);
router.post("/course/:code/link", isAdmin, linkLegacyCourse);
router.get("/course/:code/retirement", isAdmin, catchAsync(previewRetirement));
router.delete("/course/:code/delete", isAdmin, catchAsync(retireCourse));
mountDelivery(router, "/files", isAdmin);

export default router;
