import { validateUpload } from "../utils/upload-format.js";
import { randomUUID } from "node:crypto";
import fs from "fs";
import { driveItem, transfer } from "./graph.js";
import { FileModel } from "../modules/course/course.model.js";
import logger from "../utils/logger.js";
import { logGraphError } from "../utils/graph-error.js";
import { discardThumbnail } from "../modules/file/removal.js";
import { uploadThumbnail } from "./imagekit.js";

const parent_item_id = process.env.ONEDRIVE_FOLDER_ID;

async function createUploadSession(folderId, fileName) {
  try {
    const { data } = await driveItem(folderId, {
      method: "post",
      action: "createUploadSession",
      uploadName: fileName,
      data: { item: { "@microsoft.graph.conflictBehavior": "fail" } },
    });
    return { url: data?.uploadUrl };
  } catch (error) {
    logGraphError(logger, error);
    return false;
  }
}

async function UploadFile(
  filePath,
  { name, extension, contributor, verified },
) {
  const file = await fs.promises.readFile(filePath);
  await validateUpload(file, name, extension);
  const folderId = parent_item_id;
  const session = await createUploadSession(folderId, randomUUID() + extension);
  if (!session?.url) {
    logger.error("File upload failed", {
      attributes: {
        dependency: "microsoft-graph",
        operation: "upload-file",
        outcome: "failure",
        retryable: true,
      },
    });
    return null;
  }
  try {
    const { data } = await transfer(session.url, { body: file });
    // A pending file must not trigger sharing or public thumbnail storage.
    // Thumbnail generation is optional and cannot undo a completed upload.
    let tempThumbnailUrl;
    if (verified) {
      try {
        const thumbnail = await driveItem(data.id, { action: "thumbnails" });
        tempThumbnailUrl = thumbnail.data?.value?.[0]?.medium?.url;
      } catch {
        logger.warn("Uploaded file has no available thumbnail");
      }
    }
    const fileData = new FileModel({
      isVerified: verified,
      fileId: data.id,
      size: data.size,
      thumbnail: tempThumbnailUrl ? { url: tempThumbnailUrl } : undefined,
      name,
      contributor,
    });
    await fileData.save();
    logger.info("File saved");

    // Upload thumbnail to ImageKit in the background - don't block the response
    if (tempThumbnailUrl) {
      (async () => {
        try {
          const imgResponse = await transfer(tempThumbnailUrl, {
            responseType: "arraybuffer",
          });
          const {
            url: permanentUrl,
            fileId: imagekitFileId,
            path: imagekitPath,
          } = await uploadThumbnail(data.id, Buffer.from(imgResponse.data));
          const linked = await FileModel.updateOne(
            { _id: fileData._id, fileId: data.id },
            {
              thumbnail: {
                url: permanentUrl,
                fileId: imagekitFileId,
                path: imagekitPath,
              },
            },
          );
          if (!linked.matchedCount)
            return await discardThumbnail(imagekitFileId);
          logger.info("ImageKit thumbnail stored", {
            attributes: {
              dependency: "imagekit",
              operation: "store-thumbnail",
              outcome: "success",
            },
          });
        } catch (thumbErr) {
          logger.warn("ImageKit thumbnail upload failed", {
            error: thumbErr,
            attributes: {
              dependency: "imagekit",
              operation: "store-thumbnail",
              outcome: "failure",
              retryable: true,
            },
          });
        }
      })();
    }

    return fileData._id;
  } catch (error) {
    logGraphError(logger, error);
    return null;
  }
}

export default UploadFile;
