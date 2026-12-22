import { Router } from "express";
import catchAsync from "../../utils/catch-async.js";
import EventController from "./event.controller.js";
import isAuthenticated from "../../middleware/is-authenticated.js";

const router = Router();

router.get(
  "/examdates",
  isAuthenticated,
  catchAsync(EventController.GetExamDates),
);
export default router;
