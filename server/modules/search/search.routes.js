import { aliasTarget } from "../course/alias.js";
import isAdmin from "../../middleware/is-admin.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
import { Router } from "express";
import catchAsync from "../../utils/catch-async.js";
import CourseModel from "../course/course.model.js";

import {
  courseLabel,
  escapeRegex,
  getCourseCodeCaseInsensitiveRegex,
} from "../../utils/course.js";

const router = Router();
const pageSize = 25;

router.post(
  "/",
  isAuthenticated,
  catchAsync(async (req, res) => {
    const { words, page = 1 } = req.body ?? {};
    if (
      !Array.isArray(words) ||
      !words.length ||
      words.length > 12 ||
      words.some(
        (word) =>
          typeof word !== "string" ||
          !word.trim() ||
          word.length > 128 ||
          word.includes("\0"),
      ) ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isSafeInteger(page * pageSize)
    ) {
      return res.status(400).json({ message: "Invalid course search" });
    }

    const matches = words.map((word) => {
      const regex = new RegExp(escapeRegex(word.trim()), "i");
      return {
        $cond: [
          {
            $or: ["$code", "$name"].map((field) => ({
              $regexMatch: { input: { $ifNull: [field, ""] }, regex },
            })),
          },
          1,
          0,
        ],
      };
    });
    const rows = await CourseModel.aggregate([
      { $project: { _id: 0, name: 1, code: 1, matchCount: { $add: matches } } },
      { $match: { matchCount: { $gt: 0 } } },
      { $sort: { matchCount: -1, code: 1 } },
      { $skip: (page - 1) * pageSize },
      { $limit: pageSize + 1 },
    ]);
    res.json({
      found: rows.length > 0,
      results: rows.slice(0, pageSize).map(courseLabel),
      hasMore: rows.length > pageSize,
    });
  }),
);

// The course collection is authoritative. A second feed can go stale after
// a rename or deletion, so it no longer accepts independent writes.
router.post("/feed", isAdmin, (_req, res) => res.sendStatus(410));

router.get(
  "/available",
  isAuthenticated,
  catchAsync(async (_req, res) => {
    const courses = await CourseModel.find().select("code name").lean();
    res.json(
      courses.map((row) => ({ ...courseLabel(row), isAvailable: true })),
    );
  }),
);

router.post(
  "/isavailable",
  isAuthenticated,
  catchAsync(async (req, res) => {
    const code = req.body?.code;
    if (typeof code !== "string" || !code.trim() || code.length > 64)
      return res.status(400).json({ message: "Invalid course code" });
    const exists = await CourseModel.exists({
      code: getCourseCodeCaseInsensitiveRegex(code),
    });
    if (exists) return res.json({ isAvailable: true });
    const id = await aliasTarget(code.toUpperCase().replace(/\s+/g, ""));
    return res.json({
      isAvailable: Boolean(id && (await CourseModel.exists({ _id: id }))),
    });
  }),
);

export default router;
