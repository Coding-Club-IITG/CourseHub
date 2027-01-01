import {
  limited,
  signInStarts,
  signInCallbacks,
  courseRefresh,
} from "../../middleware/request-limits.js";
import { loginHandler } from "./sign-in.js";
import { hasRegistrationRoster } from "../../config/academic.js";
import express from "express";
const router = express.Router();
import catchAsync from "../../utils/catch-async.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
import {
  redirectHandler,
  logoutHandler,
  fetchCourses,
  fetchPreviousCourses,
} from "./auth.controller.js";

router.get("/login", limited(loginHandler, signInStarts));

function refreshCourses(load) {
  return limited(async (req, res) => {
    const { rollNumber } = req.user;
    if (!rollNumber)
      return res.status(400).json({ error: "Missing student record" });
    const courses = await load(rollNumber);
    res.json({
      courses,
      ...(load === fetchCourses && {
        hasRegistrationRoster: hasRegistrationRoster(),
      }),
    });
  }, courseRefresh);
}

router.post("/fetchCourses", isAuthenticated, refreshCourses(fetchCourses));
router.post(
  "/fetchPreviousCourses",
  isAuthenticated,
  refreshCourses(fetchPreviousCourses),
);

router.get("/login/redirect", limited(redirectHandler, signInCallbacks));

router.post("/logout", catchAsync(logoutHandler));

export default router;
