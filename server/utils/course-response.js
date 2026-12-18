import { promisify } from "node:util";
import { gzip } from "node:zlib";

const compress = promisify(gzip);

// Limit compression to large trees bundled with session restoration. Normal
// navigation and folder selection should never compete for compression workers.
export async function sendInitialCourse(req, res, value) {
  res.set("Cache-Control", "private, no-store").vary("Accept-Encoding");
  const json = JSON.stringify(value);
  res.type("application/json");
  if (
    json.length < 16 * 1024 ||
    !req.get("Accept-Encoding") ||
    req.acceptsEncodings("gzip", "identity") !== "gzip"
  ) {
    return res.send(json);
  }
  const body = await compress(json, { level: 1 });
  return res.set("Content-Encoding", "gzip").send(body);
}
