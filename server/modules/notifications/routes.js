import { trackActivity } from "../../utils/activity.js";
import { Router } from "express";
import { authenticate } from "../../middleware/is-authenticated.js";
import { budget, limited } from "../../middleware/request-limits.js";
import {
  objectId,
  privateResponse,
  requireInput,
  sameAccount,
} from "../help/input.js";
import { Summary, Announcement } from "./models.js";
import { unreadNotices, readNotices } from "./announcements.js";

const router = Router();
router.use(
  privateResponse,
  authenticate("_id email inboxRevision"),
  sameAccount,
);
const limit = budget("inbox", (req) => String(req.user._id), 120, 8);
const active = (owner) => ({ owner, expires: { $gt: new Date() } });
const personalCount = (owner) =>
  Summary.countDocuments({ ...active(owner), unread: true });
async function count(user) {
  const [n, notices] = await Promise.all([
    personalCount(user._id),
    unreadNotices(user, true),
  ]);
  return n + notices;
}
const pageSize = 20;
const order = { updated: -1, _id: -1 };

router.get(
  "/count",
  limited(
    async (req, res) => res.json({ count: await count(req.user) }),
    limit,
  ),
);

// The unread count above also refreshes when a tab becomes visible
router.use(trackActivity);

function pageFilter(cursor) {
  if (!cursor) return {};
  requireInput(
    objectId(cursor.id) &&
      Number.isSafeInteger(cursor.at) &&
      cursor.at > 0 &&
      cursor.at <= 8640000000000000,
  );
  const updated = new Date(cursor.at);
  return {
    $or: [{ updated: { $lt: updated } }, { updated, _id: { $lt: cursor.id } }],
  };
}

router.post(
  "/list",
  limited(async (req, res) => {
    const owner = req.user._id;
    const filter = pageFilter(req.body?.cursor);
    const [notices, total, rows] = await Promise.all([
      unreadNotices(req.user),
      personalCount(owner),
      Summary.find({ ...active(owner), ...filter })
        .select(
          "kind source course status approved rejected updated unread revision",
        )
        .sort(order)
        .limit(pageSize + 1)
        .lean(),
    ]);
    const shared = await Announcement.find({ ...notices.filter, ...filter })
      .select("title updated")
      .sort(order)
      .limit(pageSize + 1)
      .lean();
    const read = new Set(notices.seen.map(String));
    const merged = [
      ...rows.map((row) => ({
        ...row,
        approved: row.approved?.length,
        rejected: row.rejected?.length,
      })),
      ...shared.map((n) => ({
        ...n,
        kind: "notice",
        unread: !read.has(String(n._id)),
      })),
    ];
    merged.sort(
      (a, b) =>
        b.updated - a.updated || String(b._id).localeCompare(String(a._id)),
    );
    const items = merged.slice(0, pageSize);
    const last = items.at(-1);
    res.json({
      count: total + notices.ids.length,
      items,
      snapshot: { revision: req.user.inboxRevision ?? 0, notices: notices.ids },
      cursor:
        merged.length > pageSize ? { at: +last.updated, id: last._id } : null,
    });
  }, limit),
);

const mark = [{ $set: { readRevision: "$revision", unread: false } }];
router.post(
  "/read",
  limited(async (req, res) => {
    const { id, revision, kind } = req.body ?? {};
    requireInput(objectId(id));
    let notice;
    if (kind === "notice") notice = await readNotices(req.user, [id], true);
    else {
      requireInput(Number.isSafeInteger(revision) && revision > 0);
      await Summary.updateOne(
        { ...active(req.user._id), _id: id, revision },
        mark,
        { updatePipeline: true },
      );
    }
    res.json({ count: await count(req.user), notice });
  }, limit),
);

router.post(
  "/read-all",
  limited(async (req, res) => {
    const { revision, notices } = req.body?.snapshot ?? {};
    requireInput(Number.isSafeInteger(revision) && revision >= 0);
    await readNotices(req.user, notices);
    await Summary.updateMany(
      { ...active(req.user._id), unread: true, revision: { $lte: revision } },
      mark,
      { updatePipeline: true },
    );
    res.json({ count: await count(req.user) });
  }, limit),
);
export default router;
