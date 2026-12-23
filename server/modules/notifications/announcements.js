import { createHash } from "node:crypto";
import { Router } from "express";
import isAdmin from "../../middleware/is-admin.js";
import { budget, limited } from "../../middleware/request-limits.js";
import { indianTime } from "../../config/academic.js";
import AppError from "../../utils/app-error.js";
import { day, lockOwner } from "../help/models.js";
import {
  privateResponse,
  requireInput,
  objectId,
  field,
  retryKey,
} from "../help/input.js";
import { registeredBR } from "../br/registry.js";
import { atomic } from "../operations/record.js";
import { Announcement, Receipt } from "./models.js";

const active = () => ({ withdrawn: false, expires: { $gt: new Date() } });
const visible = async (user) => ({
  ...active(),
  ...(!(await registeredBR(user.email)) && { audience: "all" }),
});
const router = Router();
const limit = budget("announcements", (req) => String(req.admin._id), 30, 3);
router.use(privateResponse, isAdmin);

router.get("/", async (req, res) => {
  const items = await Announcement.find(active())
    .select("audience title text until")
    .sort({ updated: -1, _id: -1 })
    .lean();
  res.json({ items });
});

router.post(
  "/",
  limited(async (req, res) => {
    const { audience, until, key } = req.body ?? {};
    retryKey(key);
    const title = field(req.body.title, 120, "a title");
    const text = field(req.body.text, 2000, "a message");
    requireInput(["all", "br"].includes(audience));
    const date = typeof until === "string" && indianTime(until);
    requireInput(
      date && +date + day > Date.now(),
      "Choose an expiry date today or later in India.",
    );
    const expires = new Date(+date + day);
    const author = req.admin._id;
    const fingerprint = createHash("sha256")
      .update(JSON.stringify([title, text, audience, until]))
      .digest("hex");
    const notice = await Announcement.findOneAndUpdate(
      { author, key },
      {
        $setOnInsert: {
          title,
          text,
          audience,
          updated: new Date(),
          expires,
          until,
          fingerprint,
          withdrawn: false,
        },
      },
      { upsert: true, returnDocument: "after" },
    ).lean();
    if (notice.fingerprint !== fingerprint || notice.withdrawn)
      throw new AppError(409, "This announcement changed or was withdrawn.");
    res.json({ id: notice._id });
  }, limit),
);

router.post(
  "/withdraw",
  limited(async (req, res) => {
    const { id } = req.body ?? {};
    requireInput(objectId(id));
    // Keep only the retry marker until expiry so a lost publish response cannot restore a notice
    await Announcement.updateOne(
      { _id: id },
      {
        $set: { withdrawn: true },
        $unset: { title: 1, text: 1, audience: 1, until: 1, updated: 1 },
      },
    );
    await Receipt.deleteMany({ notice: id });
    res.json({ success: true });
  }, limit),
);
export default router;

export async function unreadNotices(user, countOnly = false) {
  const [filter, seen] = await Promise.all([
    visible(user),
    Receipt.distinct("notice", {
      owner: user._id,
      expires: { $gt: new Date() },
    }),
  ]);
  const unread = { ...filter, _id: { $nin: seen } };
  if (countOnly) return Announcement.countDocuments(unread);
  return {
    filter,
    seen,
    ids: await Announcement.distinct("_id", unread),
  };
}

export async function readNotices(user, ids, one = false) {
  requireInput(Array.isArray(ids) && ids.every(objectId));
  if (!ids.length) return;
  const filter = await visible(user);
  return atomic(async (session) => {
    if (!(await lockOwner(user._id, session)))
      throw new AppError(401, "Sign in to continue");
    const notices = await Announcement.find({ ...filter, _id: { $in: ids } })
      .select(one ? "title text expires updated" : "expires")
      .session(session)
      .lean();
    if (one && !notices.length)
      throw new AppError(404, "This announcement is no longer available.");
    if (notices.length)
      await Receipt.bulkWrite(
        notices.map((n) => ({
          updateOne: {
            filter: { owner: user._id, notice: n._id },
            update: { $setOnInsert: { expires: n.expires } },
            upsert: true,
          },
        })),
        { session },
      );
    if (one) return notices[0];
  });
}
