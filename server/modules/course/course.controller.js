import { activity, trackActivity } from "../../utils/activity.js";
import AppError from "../../utils/app-error.js";
import logger from "../../utils/logger.js";
import { normalizeCourseCode } from "../../utils/course.js";
import { readCourse } from "./browse.js";

export const getCourse = async (req, res) => {
  const { code } = req.params;
  logger.info("Course requested");

  const normalizedCode = normalizeCourseCode(code);
  if (!normalizedCode || normalizedCode.length > 64)
    throw new AppError(400, "Invalid course code");
  const courseObj = await readCourse(normalizedCode, req.user);
  if (!courseObj)
    return res.set("Cache-Control", "private, no-store").json({ found: false });

  trackActivity(req, res);
  activity.courseOpened();
  res.set("Cache-Control", "private, no-store");
  return res.json({ found: true, ...courseObj });
};
