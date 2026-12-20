import mongoose, { Schema, model, Types } from "mongoose";

export const pageSize = 40;

const identity = new Schema(
  { id: String, name: String, roll: String, role: String },
  { _id: false },
);
const summary = new Schema(
  {
    action: String,
    actor: identity,
    affected: identity,
    target: String,
    targetId: String,
    courses: [String],
    term: String,
    at: Date,
    expires: Date,
    completed: Date,
    cleaned: Date,
    counts: Schema.Types.Mixed,
    fields: Schema.Types.Mixed,
    files: [
      new Schema(
        {
          id: String,
          name: String,
          result: String,
          role: String,
          at: Date,
          feedback: Boolean,
        },
        { _id: false },
      ),
    ],
    performer: [String],
    person: [String],
    material: [String],
  },
  { versionKey: false, autoIndex: false },
);
const detail = new Schema(
  {
    operation: Schema.Types.ObjectId,
    at: Date,
    expires: Date,
    page: Number,
    rows: [Schema.Types.Mixed],
    rolls: [String],
    courses: [String],
  },
  { versionKey: false, autoIndex: false },
);
for (const schema of [summary, detail])
  schema.index({ expires: 1 }, { expireAfterSeconds: 0 });
const order = { at: -1, _id: -1 };
summary.index(order);
summary.index(
  { "fields.pages": 1, ...order },
  {
    partialFilterExpression: { "fields.pages": { $gt: 0 } },
  },
);
for (const key of [
  "action",
  "courses",
  "term",
  "performer",
  "person",
  "material",
])
  summary.index({ [key]: 1, ...order });
for (const field of ["action", "term"])
  summary.index({ [field]: 1, expires: -1 });
detail.index({ operation: 1, page: 1 }, { unique: true });
for (const key of ["rolls", "courses"])
  detail.index({ [key]: 1, at: -1, operation: -1 });

export const Operation = model("AuditOperation", summary, "auditOperations");
export const Detail = model(
  "AuditOperationDetail",
  detail,
  "auditOperationDetails",
);

export function atomic(work) {
  return mongoose.connection.transaction(work, {
    writeConcern: { w: "majority" },
    readConcern: { level: "snapshot" },
  });
}

export async function prepareOperations() {
  const server = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!server.setName && server.msg !== "isdbgrid")
    throw new Error(
      "CourseHub requires MongoDB transactions on a replica set or sharded cluster",
    );
  for (const Model of [Operation, Detail]) {
    await Model.init();
    await Model.createIndexes();
  }
  // Exercise both collections before any workers can claim jobs
  const probe = new Types.ObjectId();
  await atomic(async (session) => {
    for (const Model of [Operation, Detail]) {
      await Model.updateOne(
        { _id: probe },
        { $set: { at: new Date() } },
        { session, upsert: true },
      );
      await Model.deleteOne({ _id: probe }, { session });
    }
  });
}

const offset = 330 * 60000;
export function expiry(at) {
  const local = new Date(at.getTime() + offset);
  const day = local.getUTCDate();
  local.setUTCMonth(local.getUTCMonth() + 6, 1);
  const last = new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 0),
  ).getUTCDate();
  local.setUTCDate(Math.min(day, last));
  return new Date(local.getTime() - offset);
}

export function person(account, role) {
  if (!account?._id) throw new Error("Missing operation identity");
  return {
    id: String(account._id),
    name: account.userId || account.name,
    roll: account.rollNumber?.toString(),
    role: role || (account.userId ? "Admin" : "Student"),
  };
}

export function operation(actor, action, target, options = {}) {
  return { _id: new Types.ObjectId(), actor, action, target, ...options };
}

export function words(value) {
  return (
    String(value ?? "")
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  );
}

function keys(p) {
  return p ? [...words(p.name), ...(p.roll ? ["#" + p.roll] : [])] : [];
}

function paths(field, object) {
  return Object.fromEntries(
    Object.entries(object ?? {}).map(([k, v]) => [field + "." + k, v]),
  );
}

// Every change and its evidence use the caller's session
export async function record(
  session,
  op,
  {
    counts,
    fields,
    file,
    courses = [],
    names = [],
    affected = op.affected,
  } = {},
) {
  if (!session?.inTransaction() || !op.actor?.id)
    throw new Error("Missing transaction or actor");
  const now = new Date(),
    at = op.at ?? now;
  const expires = expiry(at);
  if (expires <= now) return;
  const insert = {
    action: op.action,
    target: op.target,
    targetId: op.targetId,
    actor: op.actor,
    affected,
    term: op.term,
    at,
    expires,
    performer: keys(op.actor),
  };
  const folders = [...(op.paths ?? [])].filter(Boolean).sort();
  if (folders.length) insert["fields.folder"] = folders.join(", ");
  const add = {};
  for (const [key, items] of Object.entries({
    person: [...keys(affected), ...(op.people ?? []).flatMap(words)],
    material: [...folders, ...(op.names ?? []), ...names, file?.name].flatMap(
      words,
    ),
    courses: [...(op.courses ?? []), ...courses],
  })) {
    if (items.length) add[key] = { $each: [...new Set(items)] };
  }
  const update = {
    $setOnInsert: insert,
    $set: { ...paths("fields", fields), ...(!op.batch && { completed: now }) },
    $inc: paths("counts", counts),
    $addToSet: add,
  };
  if (file) update.$push = { files: { ...file, at: now } };
  await Operation.updateOne({ _id: op._id }, update, {
    session,
    upsert: true,
    setDefaultsOnInsert: false,
  });
}

export async function finish(op, counts = {}, partial = false) {
  const values = paths("counts", counts);
  if (!partial) values.completed = new Date();
  await Operation.updateOne(
    { _id: op._id, expires: { $gt: new Date() } },
    { $set: values },
    { writeConcern: { w: "majority" } },
  );
}
