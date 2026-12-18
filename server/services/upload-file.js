import fs from "fs";
import { driveItem, transfer } from "./graph.js";
import { FileModel } from "../modules/course/course.model.js";
import logger from "../utils/logger.js";
import { logGraphError } from "../utils/graph-error.js";
import { uploadThumbnail, deleteThumbnail } from "./imagekit.js";

const parent_item_id = process.env.ONEDRIVE_FOLDER_ID;

async function createUploadSession(folderId, fileName) {
  try {
    const { data } = await driveItem(folderId, {
      method: "post",
      action: "createUploadSession",
      uploadName: fileName,
      data: {},
    });
    return { url: data?.uploadUrl };
  } catch (error) {
    logGraphError(logger, error);
    return false;
  }
}

async function UploadFile(filePath, fileName, verified) {
  const folderId = parent_item_id;
  const session = await createUploadSession(folderId, fileName);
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
  const file = await fs.promises.readFile(filePath);
  try {
    const { data } = await transfer(session.url, { body: file });
    const [urldata, thumbnaildata] = await Promise.all([
      driveItem(data.id, {
        method: "post",
        action: "createLink",
        data: { type: "view", scope: "organization" },
      }),
      driveItem(data.id, { action: "thumbnails" }),
    ]);

    const tempThumbnailUrl = thumbnaildata.data.value?.[0]?.medium?.url;
    const webUrl = urldata?.data?.link?.webUrl;

    const fileData = new FileModel({
      isVerified: verified,
      fileId: data.id,
      size: data.size,
      thumbnail: tempThumbnailUrl ? { url: tempThumbnailUrl } : undefined,
      name: fileName,
      downloadUrl: `${webUrl}?download=1`,
      webUrl: webUrl,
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
          await FileModel.updateOne(
            { fileId: data.id },
            {
              thumbnail: {
                url: permanentUrl,
                fileId: imagekitFileId,
                path: imagekitPath,
              },
            },
          );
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

async function DeleteFile(fileId) {
  if (
    typeof fileId !== "string" ||
    !fileId.trim() ||
    fileId === "." ||
    fileId === ".." ||
    fileId === parent_item_id
  ) {
    throw new Error("Invalid storage file ID");
  }

  try {
    const { data } = await driveItem(fileId, {
      params: { $select: "id,eTag,file,folder,remoteItem,package,root" },
    });
    if (
      data?.id !== fileId ||
      !data.file ||
      !data.eTag ||
      data.folder ||
      data.remoteItem ||
      data.package ||
      data.root
    ) {
      throw new Error("Storage item is not a local file");
    }

    // A concurrent replacement must not turn a checked file into another target.
    await driveItem(fileId, { method: "delete", etag: data.eTag });
  } catch (err) {
    logGraphError(logger, err);
    throw new Error("Unable to remove storage file");
  }

  // Delete ImageKit thumbnail in the background - don't block the response
  FileModel.findOne({ fileId })
    .lean()
    .then((fileDoc) => {
      const imagekitId = fileDoc?.thumbnail?.fileId || fileDoc?.imagekitFileId;
      if (imagekitId) {
        deleteThumbnail(imagekitId).catch((ikErr) => {
          logger.warn("ImageKit thumbnail deletion failed", {
            error: ikErr,
            attributes: {
              dependency: "imagekit",
              operation: "delete-thumbnail",
              outcome: "failure",
              retryable: true,
            },
          });
        });
      }
    })
    .catch(() => {});
}

async function RenameOneDriveFile(fileId, newName) {
  try {
    const { data } = await driveItem(fileId, {
      method: "patch",
      data: { name: newName },
    });
    return data;
  } catch (err) {
    logGraphError(logger, err);
    throw err;
  }
}

export { DeleteFile, RenameOneDriveFile };
export default UploadFile;
