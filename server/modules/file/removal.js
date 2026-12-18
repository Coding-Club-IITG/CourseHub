import { FileModel, FolderModel } from "../course/course.model.js";
import Contribution from "../contribution/contribution.model.js";
import { DeleteFile } from "../../services/upload-file.js";
import AppError from "../../utils/app-error.js";

// Retrieve the provider identity before changing local references. Only the
// server's stored item ID can be passed to the storage service.
export async function deleteFile(target, expected) {
  const id = target?._id ?? target;
  if (!/^[0-9a-f]{24}$/i.test(String(id)))
    throw new AppError(400, "Invalid file");
  const file = await FileModel.findById(String(id)).select("fileId").lean();
  if (!file) throw new AppError(404, "File not found");
  if (
    !file.fileId ||
    (expected !== undefined && file.fileId !== expected) ||
    (await FileModel.exists({ fileId: file.fileId, _id: { $ne: file._id } }))
  )
    throw new AppError(409, "Storage identity requires review");
  try {
    await DeleteFile(file.fileId);
  } catch {
    throw new AppError(502, "Unable to remove the stored file");
  }
  const result = await FileModel.deleteOne({
    _id: file._id,
    fileId: file.fileId,
  });
  if (!result.deletedCount)
    throw new AppError(409, "File changed during removal");
  return file._id;
}

export async function removeFile(id, expected) {
  const target = await deleteFile(id, expected);
  await Promise.all([
    FolderModel.updateMany(
      { childType: "File", children: target },
      { $pull: { children: target } },
    ),
    // Never sweep unrelated empty drafts, including uploads in progress.
    Contribution.deleteMany({ files: [target] }),
  ]);
  await Contribution.updateMany(
    { files: target },
    { $pull: { files: target } },
  );
}
