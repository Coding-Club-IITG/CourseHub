import isAdmin from "../../middleware/is-admin.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
import { Router } from "express";
import catchAsync from "../../utils/catch-async.js";
import SearchResult from "./search.model.js";
import CourseModel from "../course/course.model.js";

import { courseLabel, escapeRegex } from "../../utils/course.js";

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

router.post(
  "/feed",
  isAdmin,
  catchAsync(async (req, res, next) => {
    const { name, code } = req.body;
    const savedDocument = await SearchResult.create({
      name: name.toLowerCase(),
      code: code.toLowerCase(),
    });
    res.json(savedDocument);
  }),
);

router.get(
  "/available",
  isAuthenticated,
  catchAsync(async (req, res, next) => {
    const availableCourses = await SearchResult.find({ isAvailable: true });
    return res.json(availableCourses);
  }),
);

router.post(
  "/isavailable",
  isAuthenticated,
  catchAsync(async (req, res, next) => {
    const { code } = req.body;
    const course = await SearchResult.findOne({ code: code?.toLowerCase() });
    if (!course) return res.json({ isAvailable: false });
    return res.json({ isAvailable: course.isAvailable });
  }),
);

export default router;
