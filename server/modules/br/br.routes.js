import { csvUpload } from "../../middleware/csv.js";
import { imports, limited } from "../../middleware/request-limits.js";
import express from "express";
import {
  updateBRs,
  createBR,
  deleteBR,
  getBRs,
  getCoursesWithoutBR,
} from "./br.controller.js";
import isAdmin from "../../middleware/is-admin.js";
const router = express.Router();

router.post("/updateList", isAdmin, limited(csvUpload(updateBRs), imports));
router.post("/create", isAdmin, createBR);
router.get("/allBRs", isAdmin, getBRs);
router.get("/coursesWithoutBR", isAdmin, getCoursesWithoutBR);
router.delete("/delete", isAdmin, deleteBR);

export default router;
