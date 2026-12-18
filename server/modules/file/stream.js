import { pipeline } from "node:stream/promises";
import { transfer } from "../../services/graph.js";
import AppError from "../../utils/app-error.js";
import { inlineFormat } from "../../utils/inline-format.js";

export function readRange(header) {
  if (!header) return;
  const m = /^bytes=(\d{0,15})-(\d{0,15})$/.exec(header);
  if (
    !m ||
    (!m[1] && !Number(m[2])) ||
    (m[1] && m[2] && Number(m[1]) > Number(m[2]))
  )
    throw new AppError(416, "Invalid byte range");
  return header;
}

async function sample(stream) {
  const bytes = [];
  const iterator = stream[Symbol.asyncIterator]();
  let size = 0;
  while (size < 12) {
    const part = await iterator.next();
    if (part.done) break;
    bytes.push(part.value);
    size += part.value.length;
  }
  async function* replay() {
    yield* bytes;
    yield* iterator;
  }
  return { prefix: Buffer.concat(bytes, Math.min(12, size)), body: replay() };
}

export async function sendFile(res, { url, file, range, signal, preview }) {
  const response = await transfer(url, {
    signal,
    range,
    responseType: "stream",
  });
  const stream = response.data;
  try {
    let body = stream;
    let mime;
    if (preview) {
      // A later range may start in the middle of a file. Inspect the actual
      // header from the same temporary location before permitting inline use.
      if (response.status === 206) {
        const head = await transfer(url, {
          range: "bytes=0-11",
          signal,
          responseType: "stream",
        });
        try {
          const { prefix } = await sample(head.data);
          mime = inlineFormat(file.name, prefix);
        } finally {
          head.data.destroy();
        }
      } else {
        const inspected = await sample(stream);
        mime = inlineFormat(file.name, inspected.prefix);
        body = inspected.body;
      }
    }
    if (response.status === 206) {
      const received = response.headers["content-range"];
      if (!range || !/^bytes \d+-\d+\/\d+$/.test(received))
        throw new AppError(502, "Invalid storage range");
      res.status(206).set("Content-Range", received);
    }
    res.attachment(file.name);
    res.type(mime || "application/octet-stream");
    res.set("Content-Security-Policy", "default-src 'none'; sandbox");
    res.set("Accept-Ranges", "bytes");
    if (mime)
      res.set(
        "Content-Disposition",
        res.get("Content-Disposition").replace(/^attachment/, "inline"),
      );
    await pipeline(body, res, { signal });
  } finally {
    stream.destroy();
  }
}
