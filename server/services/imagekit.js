import ImageKit, { toFile } from "@imagekit/nodejs";

// Wait for the first request so the environment has loaded
let _ik = null;
function getClient() {
  if (!_ik) {
    if (
      !process.env.IMAGEKIT_PUBLIC_KEY ||
      !process.env.IMAGEKIT_PRIVATE_KEY ||
      !process.env.IMAGEKIT_URL_ENDPOINT
    ) {
      throw new Error(
        "IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY and IMAGEKIT_URL_ENDPOINT must be set in .env",
      );
    }
    _ik = new ImageKit({
      publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
      privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
      urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT,
    });
  }
  return _ik;
}

// Reuse the CourseHub file ID so retries overwrite the same thumbnail
export async function uploadThumbnail(fileId, imageBuffer, signal) {
  const fileObject = await toFile(imageBuffer, `${fileId}.webp`, {
    type: "image/webp",
  });
  const response = await getClient().files.upload(
    {
      file: fileObject,
      isPrivateFile: true,
      fileName: `${fileId}.webp`,
      folder: "/thumbnails",
      useUniqueFileName: false,
      transformation: {
        pre: "f-webp,q-80",
      },
    },
    { signal, timeout: 15000, maxRetries: 0 },
  );
  return {
    url: response.url,
    fileId: response.fileId,
    path: response.filePath || `/thumbnails/${fileId}.webp`,
  };
}

// Use ImageKit's own file ID for deletion
export async function deleteThumbnail(imagekitFileId, signal) {
  try {
    await getClient().files.delete(imagekitFileId, {
      signal,
      timeout: 15000,
      maxRetries: 0,
    });
  } catch (error) {
    if (error.status !== 404) throw error;
  }
}

export default getClient;
