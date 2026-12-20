import { activity } from "../../utils/activity.js";
import { randomUUID } from "node:crypto";
import Contribution from "./contribution.model.js";
import { FolderModel } from "../course/course.model.js";
import { registeredBR } from "../br/registry.js";
import { overlaps, registeredCourses } from "../course/entitlement.js";
import { coursesForTarget } from "../course/membership.js";
import { courseCode as requireCode } from "../../utils/content-fields.js";
import AppError from "../../utils/app-error.js";

export async function authorizeDestination(
  user,
  parentFolder,
  courseCode,
  impact,
  paths,
) {
  const [destination, codes, eligible, br] = await Promise.all([
    FolderModel.exists({ _id: parentFolder, childType: "File" }),
    coursesForTarget(parentFolder, { paths }),
    registeredCourses([user.rollNumber]),
    registeredBR(user.email),
  ]);
  if (!destination || !codes.has(courseCode) || !overlaps(eligible, codes)) {
    throw new AppError(403, "Not eligible to contribute to this folder");
  }
  if (impact) impact.push(...codes);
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
  const code = requireCode(courseCode);
  await authorizeDestination(req.user, parentFolder, code);
  const contributionId = randomUUID();
  await Contribution.create({
    contributionId,
    parentFolder,
    courseCode: code,
    uploadedBy: String(req.user._id),
    description: description.trim(),
    expectedFiles: count,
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
  // Check BR access again in case it changed during the batch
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

export function uploadContribution(receive, handle) {
  return async (req, res) => {
    req.submission = await authorizeUpload(req);
    await receive(req, res, handle);
  };
}
