import { driveItem, transfer } from "../../services/graph.js";
import AppError from "../../utils/app-error.js";
import { uploadThumbnail, isImageKitUrl } from "../../services/imagekit.js";

import { FileModel } from "../course/course.model.js";

export async function thumbnail(req, res) {
  const id = req.body?.id;
  if (typeof id !== "string" || !/^[a-f0-9]{24}$/i.test(id))
    throw new AppError(400, "Invalid file");

  // 1. Already a permanent ImageKit URL in DB - return immediately.
  // .lean() returns the raw stored value so legacy string thumbnails stay
  // strings (a hydrated doc wraps the nested `thumbnail` path as an object,
  // which breaks the `typeof === "string"` check below).
  const file = await FileModel.findOne({ _id: id, isVerified: true })
    .select("thumbnail fileId")
    .lean();
  if (!file?.fileId) throw new AppError(404, "Thumbnail not found");
  const { fileId } = file;
  const storedThumbnailUrl =
    typeof file?.thumbnail === "string" ? file.thumbnail : file?.thumbnail?.url;

  if (storedThumbnailUrl && isImageKitUrl(storedThumbnailUrl)) {
    return res.status(200).json(storedThumbnailUrl);
  }

  // 2. Fetch a fresh temporary URL from Graph API (legacy files with expired OneDrive URLs)
  const thumbnaildata = await driveItem(fileId, { action: "thumbnails" });
  const thumbnailurl = thumbnaildata.data.value?.[0]?.medium?.url;
  if (!thumbnailurl) throw new AppError(404, "Thumbnail not found");

  // 3. Download raw image bytes and upload to ImageKit as WebP permanently
  const imgResponse = await transfer(thumbnailurl, {
    responseType: "arraybuffer",
  });
  const {
    url: permanentUrl,
    fileId: imagekitFileId,
    path: imagekitPath,
  } = await uploadThumbnail(fileId, Buffer.from(imgResponse.data));

  // 4. Persist permanent URL to DB so this file never hits Graph API again
  await FileModel.updateOne(
    { _id: file._id, fileId, isVerified: true },
    {
      $set: {
        thumbnail: {
          url: permanentUrl,
          fileId: imagekitFileId,
          path: imagekitPath,
        },
      },
    },
  );

  return res.status(200).json(permanentUrl);
}
