import { download } from "../operations/download.js";
import { search, detail } from "../operations/read.js";
import { retireCourse, previewRetirement } from "../course/retirement.js";
import { mountDelivery } from "../file/delivery.js";
import {
  limited,
  drafts,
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
import { discordWorker } from "../academic/discord.js";
import { reminderList, updateReminder } from "../academic/reminders.js";
const router = express.Router();
router.use("/operations", isAdmin, (_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
router.post("/operations/search", catchAsync(search));
router.post("/operations/detail", catchAsync(detail));
router.post(
  "/operations/download",
  express.urlencoded({ extended: false, limit: "16kb" }),
  catchAsync(download),
);
router.get(
  "/semester/reminders",
  isAdmin,
  catchAsync(async (req, res) => {
    const { counts, current, today, term, tasks } = await reminderList(
      req.query.term,
    );
    const summary = {
      counts,
      current,
      today,
      term,
      online: discordWorker.online(),
    };
    res
      .set("Cache-Control", "private, no-store")
      .json(req.query.summary === "1" ? summary : { ...summary, tasks });
  }),
);
router.post("/semester/reminders", isAdmin, limited(updateReminder, drafts));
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
  // Up to two lists of approved row numbers for a 10,000-row CSV
  limited(csvUpload(uploadCourses, { fieldSize: 128 * 1024 }), imports),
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
