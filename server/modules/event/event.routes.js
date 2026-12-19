import { limited, imports } from "../../middleware/request-limits.js";
import { timetableAdmin } from "./timetable.js";
import { Router } from "express";
import catchAsync from "../../utils/catch-async.js";
import EventController from "./event.controller.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
import isAdmin from "../../middleware/is-admin.js";

const router = Router();
router.get("/admin/timetable", isAdmin, catchAsync(timetableAdmin));
router.post("/admin/timetable", isAdmin, limited(timetableAdmin, imports));

router.get(
  "/examdates",
  isAuthenticated,
  catchAsync(EventController.GetExamDates),
);
router.all("/admin/examdates", isAdmin, (_req, res) =>
  res.status(410).json({ message: "Use Semester to manage term dates." }),
);
router.post("/create", isAdmin, (_req, res) => res.sendStatus(410));
export default router;
