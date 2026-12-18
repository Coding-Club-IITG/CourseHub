import { Router } from "express";
import catchAsync from "../../utils/catch-async.js";
import EventController from "./event.controller.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
import isAdmin from "../../middleware/is-admin.js";

const router = Router();

router.get(
  "/examdates",
  isAuthenticated,
  catchAsync(EventController.GetExamDates),
);
router.get(
  "/admin/examdates",
  isAdmin,
  catchAsync(EventController.GetAdminExamDates),
);
router.put(
  "/admin/examdates",
  isAdmin,
  catchAsync(EventController.UpsertExamDates),
);
router.post("/create", isAdmin, catchAsync(EventController.CreateEvent));
export default router;
