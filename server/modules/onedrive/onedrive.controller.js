import { transfer } from "../../services/graph.js";
import {
  approvedImage,
  thumbnailFor,
  signedImage,
} from "../../services/thumbnail.js";
import { inlineFormat } from "../../utils/inline-format.js";
import { targetCourses } from "../course/membership.js";
import { canSeeFile } from "../file/visibility.js";
import { FileModel } from "../course/course.model.js";
import AppError from "../../utils/app-error.js";

const unavailable = () => new AppError(404, "Thumbnail unavailable");
const valid = (id) => typeof id === "string" && /^[a-f0-9]{24}$/.test(id);
const fields = "fileId thumbnail.url isVerified";

// Renew all expired grants in a visible batch without one ancestry
// lookup per item. Only approved, still-reachable files receive grants.
export async function thumbnails(req, res) {
  const ids = req.body?.ids;
  if (
    !Array.isArray(ids) ||
    ids.length > 100 ||
    !ids.length ||
    !ids.every(valid)
  )
    throw new AppError(400, "Invalid thumbnail request");
  const [files, paths] = await Promise.all([
    FileModel.find({ _id: { $in: ids }, isVerified: true })
      .select(fields)
      .lean(),
    targetCourses(ids, { files: true }),
  ]);
  const result = {};
  for (const file of files) {
    const id = String(file._id);
    if (paths.get(id)?.size) result[id] = thumbnailFor(file);
  }
  return res.set("Cache-Control", "private, no-store").json(result);
}

export async function thumbnail(req, res) {
  const { id, token } = req.params;
  if (!valid(id)) throw unavailable();
  let src;
  let cache = "private, no-store";
  if (token) {
    const grant = approvedImage(id, token);
    if (!grant) throw unavailable();
    src = grant.signed;
    cache =
      "private, max-age=" +
      Math.max(0, Math.floor((grant.expires - Date.now()) / 1000));
  } else {
    const file = await FileModel.findById(id).select(fields).lean();
    if (!file || !(await canSeeFile(req.user, file))) throw unavailable();
    const paths = await targetCourses([id], { files: true });
    if (!paths.get(id)?.size) throw unavailable();
    src = signedImage(file);
  }
  if (!src) throw unavailable();
  const controller = new AbortController();
  res.once("close", () => controller.abort());
  const { data } = await transfer(src, {
    responseType: "arraybuffer",
    signal: controller.signal,
  });
  const bytes = Buffer.from(data);
  const type = [".webp", ".png", ".jpg"]
    .map((ext) => inlineFormat(ext.slice(1) + ext, bytes))
    .find(Boolean);
  if (!type) throw unavailable();
  res
    .set({
      "Cache-Control": cache,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Type": type,
    })
    .send(bytes);
}
