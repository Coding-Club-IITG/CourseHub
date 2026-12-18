import express from "express";
import isAuthenticated from "../../middleware/is-authenticated.js";
import { thumbnail } from "./onedrive.controller.js";

const router = express.Router();
router.post("/thumbnail", isAuthenticated, thumbnail);
router.get(
  ["/:id", "/makeCourseById/:id", "/preview/:id", "/download/:id"],
  (_req, res) => res.sendStatus(410),
);

export default router;
