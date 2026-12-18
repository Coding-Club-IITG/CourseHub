import { transfer } from "./graph.js";
import { inlineFormat } from "../utils/inline-format.js";
import { randomUUID } from "node:crypto";
import getClient from "./imagekit.js";

// Cache only approved grants. The protected route also checks the live
// session. Pending images never enter this cache.
const grants = new Map();
const lifetime = 300;
const capacity = 10000;
const endpoint = () => process.env.IMAGEKIT_URL_ENDPOINT?.replace(/\/+$/, "");

export function pathFor(file) {
  const { fileId, thumbnail } = file;
  const url = typeof thumbnail === "string" ? thumbnail : thumbnail?.url;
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
  // ImageKit may append a cache timestamp. Only sign the canonical path.
  if (
    url === expected ||
    (url.startsWith(expected) &&
      /^\?updatedAt=\d+$/.test(url.slice(expected.length)))
  )
    return path;
}

export function signedImage(file) {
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
    if (!parsed.searchParams.has("ik-s") || !parsed.searchParams.has("ik-t"))
      return;
    return url;
  } catch {
    return;
  }
}

export function thumbnailFor(file) {
  const id = String(file._id);
  if (file.isVerified !== true)
    return pathFor(file) ? "/api/file/thumbnail/pending/" + id : undefined;
  const prior = grants.get(id),
    now = Date.now();
  const source = file.thumbnail?.url;
  if (
    prior &&
    prior.expires > now + 5000 &&
    prior.fileId === file.fileId &&
    source &&
    source === prior.source
  )
    return prior.url;
  const signed = signedImage(file);
  if (!signed) return;
  const token = randomUUID();
  const url =
    process.env.IMAGEKIT_UNSIGNED_BLOCKED === "true"
      ? signed
      : "/api/file/thumbnail/" + id + "/" + token;
  const expires = Number(new URL(signed).searchParams.get("ik-t")) * 1000;
  if (
    !Number.isFinite(expires) ||
    expires <= now ||
    expires > now + lifetime * 1000
  )
    return;
  grants.delete(id);
  if (grants.size >= capacity) grants.delete(grants.keys().next().value);
  grants.set(id, { token, expires, fileId: file.fileId, source, signed, url });
  return url;
}

export function approvedImage(id, token) {
  const grant = grants.get(id);
  if (grant?.token === token && grant.expires > Date.now()) return grant;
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
