import { Router } from "express";
import isAuthenticated from "../../middleware/is-authenticated.js";
import { budget, limited } from "../../middleware/request-limits.js";
import {
  objectId,
  privateResponse,
  requireInput,
  sameAccount,
} from "../help/input.js";
import User from "../user/user.model.js";
import { Summary } from "./models.js";

const router = Router();
router.use(privateResponse, isAuthenticated, sameAccount);
const limit = budget((req) => String(req.user._id), 120, 8);
const active = (owner) => ({ owner, expires: { $gt: new Date() } });
const count = (owner) =>
  Summary.countDocuments({ ...active(owner), unread: true });
const pageSize = 20;

router.get(
  "/count",
  limited(async (req, res) => {
    res.json({ count: await count(req.user._id) });
  }, limit),
);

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
    const user = await User.findById(owner).select("inboxRevision").lean();
    const snapshot = user?.inboxRevision ?? 0;
    const [total, rows] = await Promise.all([
      count(owner),
      Summary.find({ ...active(owner), ...filter })
        .select(
          "kind source course status approved rejected updated unread revision",
        )
        .sort({ updated: -1, _id: -1 })
        .limit(pageSize + 1)
        .lean(),
    ]);
    const items = rows
      .slice(0, pageSize)
      .map((row) => ({
        ...row,
        approved: row.approved?.length,
        rejected: row.rejected?.length,
      }));
    const last = items.at(-1);
    res.json({
      count: total,
      items,
      snapshot,
      cursor:
        rows.length > pageSize ? { at: +last.updated, id: last._id } : null,
    });
  }, limit),
);

const mark = [{ $set: { readRevision: "$revision", unread: false } }];
router.post(
  "/read",
  limited(async (req, res) => {
    const { id, revision } = req.body ?? {};
    requireInput(
      objectId(id) && Number.isSafeInteger(revision) && revision > 0,
    );
    const owner = req.user._id;
    await Summary.updateOne({ ...active(owner), _id: id, revision }, mark, {
      updatePipeline: true,
    });
    res.json({ count: await count(owner) });
  }, limit),
);
router.post(
  "/read-all",
  limited(async (req, res) => {
    const { snapshot } = req.body ?? {};
    requireInput(Number.isSafeInteger(snapshot) && snapshot >= 0);
    const owner = req.user._id;
    await Summary.updateMany(
      { ...active(owner), unread: true, revision: { $lte: snapshot } },
      mark,
      { updatePipeline: true },
    );
    res.json({ count: await count(owner) });
  }, limit),
);
export default router;
