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

const notice = new Schema(
  {
    author: Schema.Types.ObjectId,
    key: String,
    fingerprint: String,
    title: String,
    text: String,
    audience: String,
    until: String,
    updated: Date,
    expires: Date,
    withdrawn: Boolean,
  },
  { versionKey: false },
);
notice.index({ author: 1, key: 1 }, { unique: true });
notice.index({ withdrawn: 1, updated: -1, _id: -1 });
notice.index({ expires: 1 }, { expireAfterSeconds: 0 });
export const Announcement = model("Announcement", notice);
const receipt = new Schema(
  {
    owner: Schema.Types.ObjectId,
    notice: Schema.Types.ObjectId,
    expires: Date,
  },
  { versionKey: false },
);
receipt.index({ owner: 1, notice: 1 }, { unique: true });
receipt.index({ notice: 1 });
receipt.index({ expires: 1 }, { expireAfterSeconds: 0 });
export const Receipt = model("AnnouncementRead", receipt);
