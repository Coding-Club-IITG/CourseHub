import config from "../config/default.js";

function webOrigin(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.origin : null;
  } catch {
    return null;
  }
}

const client = webOrigin(config.clientURL || "https://coursehub.codingclub.in");
const local = ["http://localhost:5173", "http://localhost:5174"];
const development =
  process.env.NODE_ENV === "development" ||
  (!process.env.NODE_ENV && local.includes(client));

export const origins = [client, ...(development ? local : [])].filter(Boolean);

const safe = new Set(["GET", "HEAD", "OPTIONS"]);
export function requireWriteOrigin(req, res, next) {
  if (safe.has(req.method)) return next();
  // Origin takes precedence, including an opaque "null" origin. Never
  // derive the allowlist from a client-supplied host or forwarding header.
  const source = req.get("origin") ?? webOrigin(req.get("referer"));
  if (!origins.includes(source)) {
    return res.status(403).json({ message: "Request origin not permitted" });
  }
  next();
}
