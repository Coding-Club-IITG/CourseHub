import { pipeline } from "node:stream/promises";
import { driveItem, transfer } from "../../services/graph.js";
import { FileModel } from "../course/course.model.js";
import { coursesForTarget } from "../course/membership.js";
import { canSeeFile } from "./visibility.js";
import AppError from "../../utils/app-error.js";

const unavailable = () => new AppError(404, "File unavailable");

async function resolveFile(req, approvedOnly) {
  const id = req.params.id;
  if (!/^[a-f0-9]{24}$/i.test(id)) throw unavailable();
  const file = await FileModel.findById(id)
    .select("name fileId isVerified")
    .lean();
  if (!file?.fileId || (approvedOnly && file.isVerified !== true))
    throw unavailable();
  if (!req.admin && !(await canSeeFile(req.user, file))) throw unavailable();
  const [courses, duplicate] = await Promise.all([
    coursesForTarget(id, { files: true }),
    FileModel.exists({ fileId: file.fileId, _id: { $ne: file._id } }),
  ]);
  if (!courses.size || duplicate) throw unavailable();
  return file;
}

async function contentLocation(file, signal) {
  const { data } = await driveItem(file.fileId, { signal });
  if (data?.id !== file.fileId || !data.file || data.remoteItem || data.folder)
    throw unavailable();
  try {
    const url = new URL(data["@microsoft.graph.downloadUrl"]);
    if (url.protocol === "https:" && !url.username && !url.password)
      return url.href;
  } catch {
    // Missing and invalid provider capabilities have the same response.
  }
  throw new AppError(502, "File download unavailable");
}

function deliver(action) {
  return async (req, res, next) => {
    const controller = new AbortController();
    const { signal } = controller;
    res.once("close", () => controller.abort());
    res.set({
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    });
    try {
      const file = await resolveFile(req, action === "archive");
      if (signal.aborted) return;
      const url = await contentLocation(file, signal);
      if (action === "download" && file.isVerified === true)
        return res.redirect(302, url);

      // Pending transfers never give the browser a provider capability.
      const response = await transfer(url, { signal, responseType: "stream" });
      res.attachment(file.name);
      res.type("application/octet-stream");
      await pipeline(response.data, res, { signal });
    } catch (error) {
      if (signal.aborted || res.destroyed) return;
      next(error);
    }
  };
}

export function mountDelivery(router, base, authenticate) {
  router.get(base + "/:id/download", authenticate, deliver("download"));
  router.get(base + "/:id/preview", authenticate, deliver("preview"));
  router.get(base + "/:id/archive", authenticate, deliver("archive"));
}
