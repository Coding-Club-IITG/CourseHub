import { transfer } from "./graph.js";
import { inlineFormat } from "../utils/inline-format.js";
import getClient from "./imagekit.js";

// Only cache links for approved files
const grants = new Map();
const lifetime = 300;
const capacity = 10000;
const endpoint = () => process.env.IMAGEKIT_URL_ENDPOINT?.replace(/\/+$/, "");
const sourceFor = ({ thumbnail }) =>
  typeof thumbnail === "string" ? thumbnail : thumbnail?.url;

export function pathFor(file) {
  const { fileId } = file;
  const url = sourceFor(file);
  const base = endpoint();
  if (
    !base ||
    typeof url !== "string" ||
    !fileId ||
    !/^[a-zA-Z0-9!_.-]+$/.test(fileId)
  )
    return;
  const path = "/thumbnails/" + fileId + ".webp";
  const expected = base + path;
  // Drop ImageKit's optional timestamp before signing the path
  if (
    url === expected ||
    (url.startsWith(expected) &&
      /^\?updatedAt=\d+$/.test(url.slice(expected.length)))
  )
    return path;
}

function sign(file) {
  const src = pathFor(file);
  if (!src) return;
  try {
    const url = getClient().helper.buildSrc({
      urlEndpoint: endpoint(),
      src,
      signed: true,
      expiresIn: lifetime,
    });
    const parsed = new URL(url);
    const expires = Number(parsed.searchParams.get("ik-t")) * 1000;
    const now = Date.now();
    if (
      !parsed.searchParams.get("ik-s") ||
      !Number.isFinite(expires) ||
      expires <= now ||
      expires > now + lifetime * 1000
    )
      return;
    return { url, expires };
  } catch {
    return;
  }
}

export function signedImage(file) {
  return sign(file)?.url;
}

export function thumbnailFor(file) {
  const id = String(file._id);
  if (file.isVerified !== true)
    return pathFor(file) ? "/api/file/thumbnail/pending/" + id : undefined;
  const prior = grants.get(id);
  const source = sourceFor(file);
  if (
    prior &&
    prior.expires > Date.now() + 5000 &&
    prior.fileId === file.fileId &&
    source &&
    source === prior.source
  )
    return prior.url;
  const signed = sign(file);
  if (!signed) return;
  grants.delete(id);
  if (grants.size >= capacity) grants.delete(grants.keys().next().value);
  grants.set(id, { ...signed, fileId: file.fileId, source });
  return signed.url;
}

export function invalidateImage(id) {
  grants.delete(String(id));
}

export async function readImage(src, signal) {
  const { data } = await transfer(src, { responseType: "arraybuffer", signal });
  const bytes = Buffer.from(data);
  const type = [".webp", ".png", ".jpg"]
    .map((ext) => inlineFormat("image" + ext, bytes))
    .find(Boolean);
  if (type) return { bytes, type };
}
