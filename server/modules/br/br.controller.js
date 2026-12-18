import { directoryPage } from "../student/directory.js";
import BR from "./br.model.js";
import User from "../user/user.model.js";
import { fetchCoursesForBr } from "../auth/auth.controller.js";
import logger from "../../utils/logger.js";
import CourseModel from "../course/course.model.js";

import { emailCollation, normalizeEmail, revokeBR } from "./registry.js";

// Mirrors normalizeCourseCode (utils/course.js) as an aggregation expression: uppercase + strip spaces.
const normalizedCodeExpr = (field) => ({
  $replaceAll: {
    input: { $toUpper: { $ifNull: [field, ""] } },
    find: " ",
    replacement: "",
  },
});

async function enroll(email) {
  const record = await BR.findOneAndUpdate(
    { email },
    { $setOnInsert: { email } },
    {
      upsert: true,
      new: true,
      includeResultMetadata: true,
      collation: emailCollation,
    },
  );
  if (!record.lastErrorObject.upserted) return null;

  // Registration is effective immediately. Academic refresh can finish later.
  User.findOne({ email })
    .collation(emailCollation)
    .select("rollNumber")
    .lean()
    .then((user) => user && fetchCoursesForBr(user.rollNumber))
    .catch((error) =>
      logger.error("BR course refresh failed", {
        error,
        attributes: {
          dependency: "academic-portal",
          operation: "refresh-br-courses",
          outcome: "failure",
          retryable: true,
        },
      }),
    );
  return record.value;
}

const updateBRs = async (req, res) => {
  const { emails } = req.body;
  if (!Array.isArray(emails) || !emails.length)
    return res.status(400).json({ error: "emails are required" });
  const keys = new Set(emails.map((row) => normalizeEmail(row?.email)));
  if (keys.has("")) return res.status(400).json({ error: "Invalid email" });
  for (const email of keys) await enroll(email);
  res.status(201).json({ message: "BRs updated successfully" });
};

const createBR = async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!email) return res.status(400).json({ error: "email is required" });
  const br = await enroll(email);
  if (!br) return res.status(409).json({ error: "BR already exists" });
  res.status(201).json({ message: "BR added", br });
};

const getAll = async (req, res, next) => {
  try {
    const list = await BR.find({});
    res.status(200).json({ list });
  } catch (err) {
    next(err);
  }
};

const deleteBR = async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!email) return res.status(400).json({ error: "email is required" });
  const result = await revokeBR(email);
  if (!result.deletedCount)
    return res.status(404).json({ error: "BR not found" });
  res.status(200).json({ message: "BR deleted successfully" });
};

const getBRs = async (req, res) => {
  const { rows, ...page } = await directoryPage(req.query, true);
  res.json({ brs: rows, ...page });
};

const getCoursesWithoutBR = async (req, res) => {
  try {
    // Normalized course codes covered by any registered BR, computed in the DB via a $lookup join.
    const coveredCodesResult = await BR.aggregate([
      { $addFields: { emailLower: { $toLower: "$email" } } },
      {
        $lookup: {
          from: User.collection.name,
          let: { emailLower: "$emailLower" },
          pipeline: [
            {
              $match: {
                $expr: { $eq: [{ $toLower: "$email" }, "$$emailLower"] },
              },
            },
            { $project: { courses: 1, _id: 0 } },
          ],
          as: "brUser",
        },
      },
      { $unwind: "$brUser" },
      {
        $unwind: { path: "$brUser.courses", preserveNullAndEmptyArrays: false },
      },
      {
        $group: {
          _id: null,
          codes: { $addToSet: normalizedCodeExpr("$brUser.courses.code") },
        },
      },
    ]);

    const coveredCodes = coveredCodesResult[0]?.codes || [];

    // Courses whose normalized code isn't in the covered set, filtered at the DB level.
    const coursesWithoutBR = await CourseModel.aggregate([
      { $addFields: { normalizedCode: normalizedCodeExpr("$code") } },
      { $match: { normalizedCode: { $nin: coveredCodes } } },
      { $project: { normalizedCode: 0 } },
    ]);

    res.status(200).json({ coursesWithoutBR });
  } catch (error) {
    logger.error("Unassigned course query failed", {
      error,
      attributes: {
        dependency: "mongodb",
        operation: "query-unassigned-courses",
        outcome: "failure",
        retryable: false,
      },
    });
    res.status(500).json({ error: "Internal Server Error" });
  }
};
export { updateBRs, createBR, getAll, deleteBR, getBRs, getCoursesWithoutBR };
