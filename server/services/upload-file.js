import fs from "fs";
import { getAccessToken } from "../modules/onedrive/onedrive.controller.js";
import axios from "axios";
import { FileModel } from "../modules/course/course.model.js";
import Contribution from "../modules/contribution/contribution.model.js";
import logger from "../utils/logger.js";
import { logGraphError } from "../utils/graph-error.js";
import { uploadThumbnail, deleteThumbnail } from "./imagekit.js";

const parent_item_id = process.env.ONEDRIVE_FOLDER_ID;

async function createUploadSession(folderId, fileName) {
  const access_token = await getAccessToken();
  const url = `https://graph.microsoft.com/v1.0/me/drive/items/${folderId}:/${fileName}:/createUploadSession`;
  const config = {
    headers: {
      Authorization: `Bearer ${access_token}`,
    },
  };

  try {
    const { data } = await axios.post(url, {}, config);
    return { url: data?.uploadUrl, access_token };
  } catch (error) {
    logGraphError(logger, error);
    return false;
  }
}

async function UploadFile(contributionId, filePath, fileName) {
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
  const { url, access_token } = session;
  const existingContribution = await Contribution.findOne({ contributionId });
  const file = fs.readFileSync(`${filePath}${fileName}`);
  const config = {
    headers: {
      "Content-Range": `bytes 0-${file.length - 1}/${file.length}`,
    },
  };
  try {
    const { data } = await axios.put(url, file, config);
    const createurllink = `https://graph.microsoft.com/v1.0/me/drive/items/${data.id}/createLink`;
    const thumbnaillink = `https://graph.microsoft.com/v1.0/me/drive/items/${data.id}/thumbnails`;

    // Run createLink and thumbnail fetch in parallel
    const [urldata, thumbnaildata] = await Promise.all([
      axios.post(
        createurllink,
        { type: "view", scope: "organization" },
        {
          headers: {
            Authorization: `Bearer ${access_token}`,
            "Content-Type": "application/json",
          },
        },
      ),
      axios.get(thumbnaillink, {
        headers: { Authorization: `Bearer ${access_token}` },
      }),
    ]);

    const tempThumbnailUrl = thumbnaildata.data.value?.[0]?.medium?.url;
    const webUrl = urldata?.data?.link?.webUrl;

    const fileData = new FileModel({
      isVerified: !!existingContribution?.approved,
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
          const imgResponse = await axios.get(tempThumbnailUrl, {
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

  const accessToken = await getAccessToken();
  const url = `https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(fileId)}`;
  const headers = { Authorization: `Bearer ${accessToken}` };
  try {
    const { data } = await axios.get(url, {
      headers,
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
    await axios.delete(url, {
      headers: { ...headers, "If-Match": data.eTag },
    });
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
  const access_token = await getAccessToken();
  const url = `https://graph.microsoft.com/v1.0/me/drive/items/${fileId}`;
  const config = {
    headers: {
      Authorization: `Bearer ${access_token}`,
      "Content-Type": "application/json",
    },
  };
  const _data = {
    name: newName,
  };
  try {
    const { data } = await axios.patch(url, _data, config);
    return data;
  } catch (err) {
    logGraphError(logger, err);
    throw err;
  }
}

export { DeleteFile, RenameOneDriveFile };
export default UploadFile;
