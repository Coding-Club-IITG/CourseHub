import { Summary, Announcement, Receipt } from "../notifications/models.js";
import { model, Schema } from "mongoose";
import User from "../user/user.model.js";

export const day = 86400000;
const request = new Schema(
  {
    owner: Schema.Types.ObjectId,
    subject: String,
    reference: {
      type: new Schema(
        { code: String, name: String, path: [String], labels: [String] },
        { _id: false },
      ),
    },
    status: { type: String, enum: ["needs", "waiting", "resolved"] },
    revision: Number,
    updated: Date,
    waitingSince: Date,
    resolvedAt: Date,
    expires: Date,
    lastBy: String,
  },
  { versionKey: false },
);
request.index({ owner: 1, updated: -1, _id: -1 });
request.index({ owner: 1, status: 1 });
request.index({ status: 1, waitingSince: 1, _id: 1 });
request.index({ status: 1, updated: -1, _id: -1 });
request.index({ expires: 1 }, { sparse: true });
export const Request = model("HelpRequest", request);

export const pendingCount = () => Request.countDocuments({ status: "needs" });

const message = new Schema(
  {
    request: Schema.Types.ObjectId,
    actor: String,
    admin: String,
    action: String,
    key: String,
    referenceCode: String,
    revision: Number,
    at: Date,
    text: String,
  },
  { versionKey: false },
);
message.index({ request: 1, revision: -1 }, { unique: true });
message.index({ actor: 1, action: 1, key: 1 }, { unique: true });
export const Message = model("HelpMessage", message);

// Serialise writes for this student with account removal and the five-request limit
export async function lockOwner(owner, session) {
  const result = await User.findOneAndUpdate(
    { _id: owner, disabledAt: null },
    { $inc: { inboxRevision: 1 } },
    { session, returnDocument: "after", projection: { inboxRevision: 1 } },
  );
  return result?.inboxRevision;
}

export async function removeThreads(filter, limit) {
  const requests = await Request.find(filter).select("_id").limit(limit).lean();
  for (const { _id } of requests) {
    // A disabled owner or expired thread can no longer receive replies
    const rows = await Message.find({ request: _id })
      .select("_id")
      .limit(500)
      .lean();
    if (rows.length)
      await Message.deleteMany({ _id: { $in: rows.map((m) => m._id) } });
    if (rows.length < 500) await Request.deleteOne({ _id, ...filter });
  }
  return requests.length;
}

export async function deleteInbox(owner) {
  await Summary.deleteMany({ owner });
  await Receipt.deleteMany({ owner });
  while (await removeThreads({ owner }, 20)) {
    // Finish removing disabled accounts even when a thread spans several batches
  }
}
export async function prepareInbox() {
  for (const Model of [Request, Message, Summary, Announcement, Receipt]) {
    await Model.init();
    await Model.createIndexes();
  }
}
