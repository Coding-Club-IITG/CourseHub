import { Types } from "mongoose";
import AppError from "./app-error.js";

export const pageSize = 40;

export function beforeId(before) {
  if (before === undefined) return {};
  if (typeof before !== "string" || !/^[a-f0-9]{24}$/i.test(before))
    throw new AppError(400, "Invalid cursor");
  return { _id: { $lt: new Types.ObjectId(before) } };
}

export function pageOf(rows) {
  const items = rows.slice(0, pageSize);
  const next = rows.length > pageSize ? String(items.at(-1)._id) : null;
  return { items, next };
}

// The profile reads the cursor from the header and renders the response array
export function sendPage(res, rows) {
  const { items, next } = pageOf(rows);
  if (next)
    res
      .set("X-Next-Cursor", next)
      .set("Access-Control-Expose-Headers", "X-Next-Cursor");
  res.set("Cache-Control", "private, no-store").json(items);
}
