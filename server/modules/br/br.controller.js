import { validEmail } from "../../utils/email.js";
import AppError from "../../utils/app-error.js";
import { registeredCourses } from "../course/entitlement.js";
import { directoryPage } from "../student/directory.js";
import BR from "./br.model.js";
import User from "../user/user.model.js";
import { fetchCoursesForBr } from "../auth/auth.controller.js";
import logger from "../../utils/logger.js";
import CourseModel from "../course/course.model.js";

import {
  emailCollation,
  enroll,
  normalizeEmail,
  revokeBR,
} from "./registry.js";

// Mirrors normalizeCourseCode (utils/course.js) as an aggregation expression: uppercase + strip spaces.
const normalizedCodeExpr = (field) => ({
  $replaceAll: {
    input: { $toUpper: { $ifNull: [field, ""] } },
    find: " ",
    replacement: "",
  },
});

// A grant is effective immediately. Limit the work triggered by a large
// import while academic records are refreshed independently of the response.
async function refreshHistory(emails) {
  for (let i = 0; i < emails.length; i += 4) {
    await Promise.all(
      emails.slice(i, i + 4).map(async (email) => {
        try {
          const user = await User.findOne({ email })
            .collation(emailCollation)
            .select("rollNumber")
            .lean();
          if (user) await fetchCoursesForBr(user.rollNumber);
        } catch {
          logger.error("BR course refresh failed", {
            attributes: {
              dependency: "academic-portal",
              operation: "refresh-br-courses",
              outcome: "failure",
              retryable: true,
            },
          });
        }
      }),
    );
  }
}

function checkedEmail(value) {
  const email = normalizeEmail(value);
  return validEmail.validate(email).error ? null : email;
}

const updateBRs = async (req, res, csv) => {
  let rows;
  if (csv) {
    const [header, ...records] = csv;
    if (header.length !== 1 || normalizeEmail(header[0]) !== "email")
      throw new AppError(400, "Use one CSV column headed email.");
    rows = records.map((row, i) => ({
      row: i + 2,
      email: row.length === 1 ? checkedEmail(row[0]) : null,
    }));
  } else {
    const records = req.body?.emails;
    if (!Array.isArray(records) || records.length > 9999)
      throw new AppError(400, "Invalid BR list");
    rows = records.map((row, i) => ({
      row: i + 1,
      email: checkedEmail(row?.email),
    }));
  }
  if (!rows.length)
    throw new AppError(400, "Provide at least one email address.");

  // Validate the complete list before granting privileges. A malformed row
  // must not quietly turn a roster into a partial import.
  const invalid = rows.filter((row) => !row.email).map((row) => row.row);
  if (invalid.length)
    return res.status(400).json({
      message:
        "No changes made. Check row(s) " +
        invalid.slice(0, 10).join(", ") +
        (invalid.length > 10 ? "…" : ""),
      invalid,
    });

  const seen = new Set();
  const results = [];
  for (const { row, email } of rows) {
    if (seen.has(email)) {
      results.push({ row, status: "duplicate" });
      continue;
    }
    seen.add(email);
    results.push({ row, email });
  }
  const added = [];
  let offset = 0;
  async function processRows() {
    while (offset < results.length) {
      const entry = results[offset++];
      if (entry.status) continue;
      try {
        entry.status = (await enroll(entry.email)) ? "added" : "existing";
      } catch {
        entry.status = "failed";
      }
      if (entry.status === "added") added.push(entry.email);
      delete entry.email;
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(4, results.length) }, processRows),
  );
  void refreshHistory(added);
  const count = (status) =>
    results.filter((row) => row.status === status).length;
  const addedCount = count("added");
  const message = `Added ${addedCount} BR${addedCount === 1 ? "" : "s"}. Already registered ${count("existing")}. Duplicate rows ${count("duplicate")}.`;
  return res.status(count("failed") ? 207 : 201).json({ message, results });
};

const createBR = async (req, res) => {
  const email = checkedEmail(req.body?.email);
  if (!email) throw new AppError(400, "Enter a valid email address.");
  const br = await enroll(email);
  if (!br) return res.status(409).json({ error: "BR already exists" });
  void refreshHistory([email]);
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
    const representatives = await BR.aggregate([
      {
        $lookup: {
          from: User.collection.name,
          localField: "email",
          foreignField: "email",
          pipeline: [
            { $match: { disabledAt: null } },
            { $project: { rollNumber: 1 } },
          ],
          as: "student",
        },
      },
      { $unwind: "$student" },
      { $group: { _id: "$student.rollNumber" } },
    ]).collation(emailCollation);
    const coveredCodes = [
      ...(await registeredCourses(representatives.map((row) => row._id))),
    ];

    // Courses whose normalized code isn't in the covered set, filtered at the DB level.
    const coursesWithoutBR = await CourseModel.aggregate([
      { $addFields: { normalizedCode: normalizedCodeExpr("$code") } },
      { $match: { normalizedCode: { $nin: coveredCodes } } },
      { $project: { code: 1, _id: 0 } },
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
