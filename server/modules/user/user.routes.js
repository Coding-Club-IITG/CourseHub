import { trackActivity } from "../../utils/activity.js";
import { finishSection } from "./tours.js";
import { privateResponse, sameAccount } from "../help/input.js";
import { budget, limited } from "../../middleware/request-limits.js";
import { changeFavourite, listFavourites } from "./favourites.js";
import { Router } from "express";
import {
  getUser,
  updateUserController,
  addReadOnly,
  deleteReadOnly,
} from "./user.controller.js";
import catchAsync from "../../utils/catch-async.js";
const router = Router();

import isAuthenticated, {
  authenticate,
} from "../../middleware/is-authenticated.js";

router.get(
  "/",
  authenticate("+tours +favouriteFileIds +favouritesRevision"),
  trackActivity,
  catchAsync(getUser),
);
router.put(
  "/tours",
  privateResponse,
  authenticate("_id email"),
  sameAccount,
  finishSection,
);
router.put(
  "/update",
  isAuthenticated,
  trackActivity,
  catchAsync(updateUserController),
);

const favouriteBudget = budget(
  "favourites",
  (req) => String(req.user._id),
  120,
  8,
);
const favouriteAccess = (fields) => [
  privateResponse,
  authenticate(fields),
  sameAccount,
  (req, res, next) => {
    if (!req.get("X-CourseHub-Account"))
      return res.status(401).json({ message: "Sign in to continue" });
    next();
  },
];
router.get(
  "/favourites",
  ...favouriteAccess("_id favouriteFileIds favouritesRevision"),
  limited(listFavourites, favouriteBudget),
);
router.post(
  "/favourites",
  ...favouriteAccess("_id"),
  trackActivity,
  limited(changeFavourite, favouriteBudget),
);
router.delete(
  "/favourites/:id",
  ...favouriteAccess("_id"),
  trackActivity,
  limited(changeFavourite, favouriteBudget),
);

router.post(
  "/readonly",
  isAuthenticated,
  trackActivity,
  catchAsync(addReadOnly),
);
router.delete(
  "/readonly/:code",
  isAuthenticated,
  trackActivity,
  catchAsync(deleteReadOnly),
);
export default router;
