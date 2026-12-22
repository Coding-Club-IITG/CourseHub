import { limited, imageBatches } from "../../middleware/request-limits.js";
import express from "express";
import isAuthenticated from "../../middleware/is-authenticated.js";
import { pendingThumbnail, thumbnails } from "./onedrive.controller.js";

const router = express.Router();
router.post("/thumbnails", isAuthenticated, limited(thumbnails, imageBatches));
router.get("/thumbnail/pending/:id", isAuthenticated, pendingThumbnail);

export default router;
