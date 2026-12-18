import { activity } from "../../utils/activity.js";
import { randomUUID } from "node:crypto";
import Contribution from "./contribution.model.js";
import { FolderModel } from "../course/course.model.js";
import { registeredBR } from "../br/registry.js";
import { overlaps, registeredCourses } from "../course/entitlement.js";
import { coursesForTarget } from "../course/membership.js";
import { normalizeCourseCode } from "../../utils/course.js";
import AppError from "../../utils/app-error.js";

async function authorizeDestination(user, parentFolder, courseCode) {
  const [destination, paths, eligible, br] = await Promise.all([
    FolderModel.exists({ _id: parentFolder, childType: "File" }),
    coursesForTarget(parentFolder),
    registeredCourses([user.rollNumber]),
    registeredBR(user.email),
  ]);
  if (!destination || !paths.has(courseCode) || !overlaps(eligible, paths)) {
    throw new AppError(403, "Not eligible to contribute to this folder");
  }
  return br;
}

export async function createDraft(req, res) {
  const { parentFolder, courseCode, description, count } = req.body ?? {};
  if (
    typeof parentFolder !== "string" ||
    !/^[a-f0-9]{24}$/i.test(parentFolder) ||
    typeof courseCode !== "string" ||
    !courseCode.trim() ||
    courseCode.length > 64 ||
    !Number.isSafeInteger(count) ||
    count < 1 ||
    count > 40 ||
    typeof description !== "string" ||
    !description.trim() ||
    description.length > 1000
  ) {
    throw new AppError(400, "Invalid contribution");
  }
  const code = normalizeCourseCode(courseCode);
  const approved = await authorizeDestination(req.user, parentFolder, code);
  const contributionId = randomUUID();
  await Contribution.create({
    contributionId,
    parentFolder,
    courseCode: code,
    uploadedBy: String(req.user._id),
    description: description.trim(),
    approved,
    remaining: count,
  });
  activity.contributed();
  res.json({ created: true, contributionId });
}

async function authorizeUpload(req) {
  const contributionId = req.get("contribution-id");
  if (!contributionId || !/^[a-f0-9-]{36}$/.test(contributionId)) {
    throw new AppError(400, "Missing contribution");
  }
  const draft = await Contribution.findOne({
    contributionId,
    uploadedBy: String(req.user._id),
    remaining: { $gt: 0 },
  })
    .select("+remaining")
    .lean();
  if (!draft) throw new AppError(403, "Contribution unavailable");
  // Recheck live authority for every transfer. The batch decision cannot
  // confer publication rights on a later file.
  const verified = await authorizeDestination(
    req.user,
    draft.parentFolder,
    draft.courseCode,
  );
  const result = await Contribution.updateOne(
    { _id: draft._id, remaining: { $gt: 0 } },
    { $inc: { remaining: -1 } },
  );
  if (!result.modifiedCount) throw new AppError(409, "Contribution closed");
  return { draft, verified };
}

const transfers = new Map();

export function uploadContribution(receive, handle) {
  return async (req, res) => {
    const key = String(req.user._id);
    const count = transfers.get(key) ?? 0;
    if (count >= 2) {
      res.set("Retry-After", "2");
      throw new AppError(429, "Finish an active upload before retrying");
    }
    transfers.set(key, count + 1);
    try {
      req.submission = await authorizeUpload(req);
      await receive(req, res, handle);
    } finally {
      const remaining = transfers.get(key) - 1;
      if (remaining) transfers.set(key, remaining);
      else transfers.delete(key);
    }
  };
}
