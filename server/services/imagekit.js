import ImageKit, { toFile } from "@imagekit/nodejs";

// Lazy singleton - deferred until first use so env vars are loaded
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

/**
 * Upload a raw image buffer to ImageKit as WebP and return the permanent URL.
 * Uses fileId as the filename so re-uploads overwrite the existing file.
 * ImageKit handles WebP conversion at the CDN edge - no sharp needed.
 */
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
      useUniqueFileName: false, // overwrite same fileId on re-upload
      transformation: {
        pre: "f-webp,q-80", // convert to WebP quality 80 at edge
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

/**
 * Delete a thumbnail from ImageKit by its internal fileId.
 */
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
