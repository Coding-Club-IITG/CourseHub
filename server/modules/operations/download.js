import { once } from "node:events";
import { Detail, pageSize } from "./record.js";
import { check, entries, filters, objectId, visible } from "./read.js";
import { dayInIndia } from "../../../ui/academic.mjs";

function parameters(body) {
  let input = body;
  if (typeof body?.selection === "string") {
    try {
      input = JSON.parse(body.selection);
    } catch {
      check(false);
    }
  }
  check(input?.scope === "page" || input?.scope === "all");
  const criteria = filters(input.filters);
  if (input.scope === "all") return { criteria };
  check(
    Array.isArray(input.ids) &&
      input.ids.length <= pageSize &&
      new Set(input.ids).size === input.ids.length,
  );
  return { criteria, ids: input.ids.map(objectId) };
}

export async function download(req, res) {
  const { criteria, ids } = parameters(req.body);
  const stop = new AbortController();
  res.once("close", () => stop.abort());
  async function send(text) {
    stop.signal.throwIfAborted();
    if (!res.write(text)) await once(res, "drain", { signal: stop.signal });
  }
  res.attachment("coursehub-operations-" + dayInIndia() + ".json");
  res.type("application/json");
  const results = entries(criteria, {
    ids,
    details: true,
    stopped: () => stop.signal.aborted,
  });
  // Only the selected page needs to preserve an explicit order
  const ordered = ids ? await Array.fromAsync(results) : results;
  if (ids) {
    const positions = new Map(ids.map((id, i) => [String(id), i]));
    ordered.sort(
      (a, b) => positions.get(String(a._id)) - positions.get(String(b._id)),
    );
  }
  await send("[");
  let comma = "";
  for await (const row of ordered) {
    if (row.expires <= new Date()) continue;
    const header = JSON.stringify(visible(row, true));
    if (!row.fields?.pages) await send(comma + header);
    else {
      await send(comma + header.slice(0, -1) + ',"rows":[');
      let index = 0;
      const parts = Detail.find({
        operation: row._id,
        expires: { $gt: new Date() },
      })
        .sort({ page: 1 })
        .select("rows page")
        .lean()
        .cursor({ batchSize: 10 });
      try {
        for await (const part of parts) {
          if (part.page !== index || row.expires <= new Date())
            throw new Error("Operation details unavailable");
          await send(
            (index ? "," : "") + JSON.stringify(part.rows).slice(1, -1),
          );
          index += Math.ceil(part.rows.length / pageSize);
        }
      } finally {
        await parts.close();
      }
      if (index !== row.fields.pages) throw new Error("Incomplete operation");
      await send("]}");
    }
    comma = ",";
  }
  res.end("]");
}
