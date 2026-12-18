import express from "express";
import catchAsync from "../../utils/catch-async.js";
import {
  thumbnail,
  getFile,
  getFilePreview,
  getFileDownload,
} from "./onedrive.controller.js";

const router = express.Router();

// These retired operations must never fall through to the item lookup.
const retiredIds = new Set(["makeallcourses", "makecoursebyid", "getcourseids"]);
router.get("/makeCourseById/:id", (_req, res) => res.sendStatus(410));
router.post("/thumbnail", catchAsync(thumbnail));
router.get(
  "/:id",
  (req, res, next) =>
    retiredIds.has(req.params.id.toLowerCase()) ? res.sendStatus(410) : next(),
  catchAsync(getFile),
);
router.get("/preview/:fileID", catchAsync(getFilePreview));
router.get("/download/:fileID", catchAsync(getFileDownload));

export default router;
