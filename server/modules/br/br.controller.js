import {
  atomic,
  operation,
  person,
  record,
  finish,
} from "../operations/record.js";

import { validEmail } from "../../utils/email.js";
import AppError from "../../utils/app-error.js";
import { registeredCourses } from "../course/entitlement.js";
import { directoryPage } from "../student/directory.js";
import BR from "./br.model.js";
import User from "../user/user.model.js";
import logger from "../../utils/logger.js";
import CourseModel from "../course/course.model.js";

import {
  emailCollation,
  enroll,
  normalizeEmail,
  revokeBR,
} from "./registry.js";

// Match course codes in MongoDB without spaces or case differences
const normalizedCodeExpr = (field) => ({
  $replaceAll: {
    input: { $toUpper: { $ifNull: [field, ""] } },
    find: " ",
    replacement: "",
  },
});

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

  // Check the whole roster before granting anyone BR access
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
  const op = operation(person(req.admin), "BR roster updated", "BR roster", {
    batch: true,
  });
  const changes = results.filter((row) => !row.status);
  // Commit small groups and isolate individual failures if a group fails
  for (let start = 0; start < changes.length; start += 100) {
    const part = changes.slice(start, start + 100);
    try {
      const inserted = await atomic(async (session) => {
        const result = await BR.bulkWrite(
          part.map(({ email }) => ({
            updateOne: {
              filter: { email },
              update: { $setOnInsert: { email } },
              upsert: true,
              collation: emailCollation,
            },
          })),
          { session },
        );
        if (result.upsertedCount)
          await record(session, op, {
            counts: { added: result.upsertedCount },
          });
        return result.upsertedIds;
      });
      part.forEach((row, i) => {
        row.status = inserted[i] ? "added" : "existing";
      });
    } catch {
      for (const row of part) {
        try {
          row.status = (await grant(row.email, op)) ? "added" : "existing";
        } catch {
          row.status = "failed";
        }
      }
    }
    for (const entry of part) delete entry.email;
  }

  const count = (status) =>
    results.filter((row) => row.status === status).length;
  const addedCount = count("added");
  if (addedCount)
    await finish(
      op,
      {
        existing: count("existing"),
        duplicate: count("duplicate"),
        failed: count("failed"),
      },
      !!count("failed"),
    );
  const message = `Added ${addedCount} BR${addedCount === 1 ? "" : "s"}. Already registered ${count("existing")}. Duplicate rows ${count("duplicate")}.`;
  return res.status(count("failed") ? 207 : 201).json({ message, results });
};

async function accessChange(session, email, admin, action) {
  const student = await User.findOne({ email })
    .collation(emailCollation)
    .select("name rollNumber")
    .session(session)
    .lean();
  const affected = student ? person(student) : { name: email };
  await record(
    session,
    operation(person(admin), action, affected.name, { affected }),
  );
}

async function grant(email, op, admin) {
  try {
    return await atomic(async (session) => {
      const br = await enroll(email, session);
      if (br) {
        if (op) await record(session, op, { counts: { added: 1 } });
        else await accessChange(session, email, admin, "BR access granted");
      }
      return br;
    });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.email) return null;
    throw error;
  }
}

const createBR = async (req, res) => {
  const email = checkedEmail(req.body?.email);
  if (!email) throw new AppError(400, "Enter a valid email address.");
  const br = await grant(email, null, req.admin);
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
  const result = await atomic(async (session) => {
    const revoked = await revokeBR(email, session);
    if (revoked.deletedCount)
      await accessChange(session, email, req.admin, "BR access revoked");
    return revoked;
  });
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
