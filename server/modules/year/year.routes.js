import express from "express";
import { addYear, deleteYear } from "./year.controller.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
import { isBR, manageCourse, manageTarget } from "../../middleware/is-br.js";

const router = express.Router();

router.post("", isAuthenticated, isBR, manageCourse, addYear);
router.delete(
  "/delete",
  isAuthenticated,
  isBR,
  manageTarget((req) => req.body?.folder?._id),
  deleteYear,
);

export default router;
