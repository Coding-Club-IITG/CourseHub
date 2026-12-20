import { finishSection } from "./tours.js";
import { privateResponse, sameAccount } from "../help/input.js";
import { Router } from "express";
import {
  getUser,
  addToFavouriteController,
  removeFromFavouritesController,
  updateUserController,
  updateDeviceToken,
  getFavouritesController,
  addReadOnly,
  deleteReadOnly,
} from "./user.controller.js";
import catchAsync from "../../utils/catch-async.js";
const router = Router();

import isAuthenticated, {
  authenticate,
} from "../../middleware/is-authenticated.js";

router.get("/", authenticate("+tours"), catchAsync(getUser));
router.put(
  "/tours",
  privateResponse,
  authenticate("_id email"),
  sameAccount,
  finishSection,
);
router.put("/update", isAuthenticated, catchAsync(updateUserController));

router.get("/favourites", isAuthenticated, catchAsync(getFavouritesController));
router.post(
  "/favourites",
  isAuthenticated,
  catchAsync(addToFavouriteController),
);

router.delete(
  "/favourites/:id",
  isAuthenticated,
  catchAsync(removeFromFavouritesController),
);
router.post("/readonly", isAuthenticated, catchAsync(addReadOnly));
router.delete("/readonly/:code", isAuthenticated, catchAsync(deleteReadOnly));
router.put("/devicetoken", isAuthenticated, catchAsync(updateDeviceToken));
export default router;
