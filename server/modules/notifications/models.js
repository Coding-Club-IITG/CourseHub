import { model, Schema } from "mongoose";

const summary = new Schema(
  {
    owner: Schema.Types.ObjectId,
    source: Schema.Types.ObjectId,
    kind: String,
    status: String,
    course: String,
    approved: [String],
    rejected: [String],
    updated: Date,
    expires: Date,
    revision: Number,
    readRevision: Number,
    unread: Boolean,
  },
  { versionKey: false },
);
summary.index({ owner: 1, kind: 1, source: 1 }, { unique: true });
summary.index({ owner: 1, updated: -1, _id: -1 });
summary.index({ owner: 1, unread: 1, expires: 1 });
summary.index({ expires: 1 }, { expireAfterSeconds: 0 });
export const Summary = model("Notification", summary);
