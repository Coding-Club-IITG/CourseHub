import express from "express";
import { getCourse } from "./course.controller.js";
import catchAsync from "../../utils/catch-async.js";
import isAuthenticated from "../../middleware/is-authenticated.js";

const router = express.Router();

router.get("/:code", isAuthenticated, catchAsync(getCourse));

export default router;
