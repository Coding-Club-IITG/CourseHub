import { atomic } from "../operations/record.js";
import {
  semesterEdit,
  preparePages,
  publicationRecord,
} from "../operations/semester.js";
import { model, Schema } from "mongoose";
import { randomUUID } from "node:crypto";
import { check } from "./validate.js";
import { termId } from "../../config/academic.js";
import AppError from "../../utils/app-error.js";

const publicationFields = {
  _id: String,
  version: String,
  current: Schema.Types.Mixed,
  meta: Schema.Types.Mixed,
};
const options = { timestamps: true, versionKey: false };
export const Catalogue = model(
  "ReferenceCatalogue",
  new Schema(publicationFields, options),
);
export const Term = model(
  "Timetable",
  new Schema(
    {
      ...publicationFields,
      previous: Schema.Types.Mixed,
      previousMeta: Schema.Types.Mixed,
    },
    options,
  ),
);
export const sharedKey = (term) => termId(term) + "/shared";
export const readTerm = (term) => Term.findById(sharedKey(term)).lean();
export const stale = () =>
  new AppError(409, "The data changed. Review the preview again.");
export async function publish(model, id, old, value, meta, session) {
  const version = randomUUID();
  const update = { version, current: value, meta };
  if (model === Term && old) {
    update.previous = old.current;
    update.previousMeta = old.meta;
  }
  check(
    Buffer.byteLength(JSON.stringify(update)) < 12 * 1024 * 1024,
    "Publication too large",
    413,
  );
  try {
    const result = await model.updateOne(
      { _id: id, version: old?.version ?? null },
      { $set: update },
      { session, upsert: !old },
    );
    if (!result.matchedCount && !result.upsertedCount) throw stale();
  } catch (error) {
    if (error.code === 11000) throw stale();
    throw error;
  }
  return update;
}
export function publication(req, kind, extra = {}) {
  return { kind, by: String(req.admin._id), at: new Date(), ...extra };
}
export async function saveTerm(req, term, old, changes, kind, extra) {
  const meta = {
    ...(kind === "restore" ? old.previousMeta : old?.meta),
    [kind]: publication(req, kind, extra),
  };
  const { op, rows } = semesterEdit(req, term, old?.current, changes, kind);
  const pages = await preparePages(rows);
  return atomic(async (session) => {
    const saved = await publish(
      Term,
      sharedKey(term),
      old,
      { ...old?.current, ...changes },
      meta,
      session,
    );
    await publicationRecord(
      session,
      op,
      pages,
      saved.version,
      { entries: rows.length },
      { asOf: extra.asOf },
    );
    return saved;
  });
}
