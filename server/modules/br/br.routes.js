import { csvUpload } from "../../middleware/csv.js";
import { imports, limited } from "../../middleware/request-limits.js";
import express from "express";
import {
  updateBRs,
  createBR,
  getAll,
  deleteBR,
  getBRs,
  getCoursesWithoutBR,
} from "./br.controller.js";
import isAdmin from "../../middleware/is-admin.js";
const router = express.Router();

const importCSV = csvUpload(updateBRs);
router.post(
  "/updateList",
  isAdmin,
  limited(
    (req, res) =>
      req.is("application/json") ? updateBRs(req, res) : importCSV(req, res),
    imports,
  ),
);
router.post("/create", isAdmin, createBR);
router.get("/all", isAdmin, getAll);
router.get("/allBRs", isAdmin, getBRs);
router.get("/coursesWithoutBR", isAdmin, getCoursesWithoutBR);
router.delete("/delete", isAdmin, deleteBR);

export default router;
