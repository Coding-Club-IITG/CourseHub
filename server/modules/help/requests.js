import { helpUpdate } from "../notifications/updates.js";
import { webhook } from "../academic/discord.js";
import AppError from "../../utils/app-error.js";
import User from "../user/user.model.js";
import { atomic } from "../operations/record.js";
import { escapeRegex } from "../../utils/course.js";
import { day, Request, Message, lockOwner } from "./models.js";
import { field, requireInput, retryKey, objectId } from "./input.js";
import { locationInput, lookup } from "./reference.js";

const available = () => ({
  $or: [{ expires: null }, { expires: { $gt: new Date() } }],
});
const unavailable = () =>
  new AppError(404, "This request is no longer available.");
const scope = (req) => (req.admin ? {} : { owner: req.user._id });
const pageSize = 20;

export async function listRequests(req, res) {
  const { page = 1, status = "needs", search = "" } = req.body ?? {};
  requireInput(
    Number.isInteger(page) &&
      page >= 1 &&
      page <= 100000 &&
      typeof search === "string" &&
      search.length <= 128 &&
      !search.includes("\0") &&
      ["needs", "waiting", "resolved"].includes(status),
  );
  const filter = { ...scope(req), ...available() };
  if (req.admin) filter.status = status;
  const order =
    req.admin && status === "needs"
      ? { waitingSince: 1, _id: 1 }
      : { updated: -1, _id: -1 };
  const stages = [
    { $match: filter },
    { $sort: order },
    { $project: { subject: 1, updated: 1, status: 1, owner: 1, lastBy: 1 } },
  ];
  const identity = [
    {
      $lookup: {
        from: User.collection.name,
        localField: "owner",
        foreignField: "_id",
        pipeline: [{ $project: { name: 1, email: 1, rollNumber: 1, _id: 0 } }],
        as: "student",
      },
    },
    { $unwind: "$student" },
  ];
  const term = req.admin && search.trim();
  if (term) {
    const pattern = new RegExp(escapeRegex(term), "i");
    stages.push(...identity, {
      $match: {
        $or: [
          { subject: pattern },
          { "student.name": pattern },
          { "student.email": pattern },
          {
            $expr: {
              $regexMatch: {
                input: { $toString: "$student.rollNumber" },
                regex: pattern,
              },
            },
          },
        ],
      },
    });
  }
  const rows = [{ $skip: (page - 1) * pageSize }, { $limit: pageSize }];
  if (req.admin && !term) rows.push(...identity);
  rows.push({ $unset: "owner" });
  const [result] = await Request.aggregate([
    ...stages,
    { $facet: { items: rows, total: [{ $count: "count" }] } },
  ]);
  res.json({
    items: result.items,
    total: result.total[0]?.count ?? 0,
    pageSize,
  });
}

export async function detail(req, res) {
  const { id, before } = req.body ?? {};
  requireInput(
    objectId(id) &&
      (before === undefined || (Number.isSafeInteger(before) && before > 0)),
  );
  const thread = await Request.findOne({
    _id: id,
    ...scope(req),
    ...available(),
  })
    .select("-owner -expires")
    .lean();
  if (!thread) throw unavailable();
  if (thread.reference && !(await lookup(thread.reference)))
    thread.reference.unavailable = true;
  const messages = await Message.find({
    request: id,
    revision: { $lte: Math.min(thread.revision, (before ?? Infinity) - 1) },
  })
    .select("text admin at action revision -_id")
    .sort({ revision: -1 })
    .limit(pageSize + 1)
    .lean();
  if (!req.admin)
    for (const row of messages) if (row.admin) row.admin = "CourseHub admin";
  const more = messages.length > pageSize;
  if (more) messages.pop();
  res.json({
    ...thread,
    closed:
      !!thread.resolvedAt &&
      Date.now() - thread.resolvedAt.getTime() >= 30 * day,
    messages: messages.reverse(),
    more,
  });
}

export const pendingCount = () => Request.countDocuments({ status: "needs" });

// A failed alert must never delay a request or cause a second send
async function alertAdmins() {
  if (process.env.NODE_ENV !== "production") return;
  const hook = webhook(process.env.DISCORD_ALERT_WEBHOOK_URL);
  if (!hook) return;
  const count = await pendingCount();
  const response = await fetch(hook.url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      allowed_mentions: { parse: [] },
      content: "CourseHub · Help requests needing a reply: " + count,
    }),
  });
  await response.body?.cancel();
}

function validate(action, body) {
  const create = action === "create";
  const allowed = create
    ? ["key", "subject", "text", "reference"]
    : ["key", "id", "revision", ...(action === "reply" ? ["text"] : [])];
  requireInput(body && Object.keys(body).every((k) => allowed.includes(k)));
  const { key, revision, id, reference } = body;
  retryKey(key);
  if (!create)
    requireInput(
      objectId(id) && Number.isSafeInteger(revision) && revision > 0,
    );
  return {
    action,
    key,
    id,
    revision,
    subject: create ? field(body.subject, 120, "a subject") : undefined,
    text:
      action !== "resolve" ? field(body.text, 2000, "a message") : undefined,
    reference: reference == null ? undefined : locationInput(reference),
  };
}

export const submit = (action) => async (req, res) => {
  const { id, revision, subject, text, key, reference } = validate(
    action,
    req.body,
  );
  const actor =
    (req.admin ? "admin:" : "student:") + (req.admin ?? req.user)._id;
  const create = action === "create";
  const result = await atomic(async (session) => {
    let thread = create
      ? null
      : await Request.findOne({
          _id: id,
          ...scope(req),
          ...available(),
        }).session(session);
    if (!create && !thread) throw unavailable();
    const owner = thread?.owner ?? req.user._id;
    const version = await lockOwner(owner, session);
    if (!version) throw unavailable();
    const previous = await Message.findOne({ actor, action, key })
      .session(session)
      .lean();
    if (previous) {
      if (create)
        thread = await Request.findOne({
          _id: previous.request,
          owner,
          ...available(),
        }).session(session);
      if (!thread) throw unavailable();
      const saved = thread.reference;
      const same = create
        ? thread.subject === subject &&
          previous.referenceCode === reference?.code &&
          String(saved?.path) === String(reference?.path)
        : String(previous.request) === id && previous.revision === revision + 1;
      if (!same || text !== previous.text)
        throw new AppError(
          409,
          "This submission changed. Check the request and try again.",
        );
      return { id: previous.request };
    }
    const now = new Date();
    const resolve = action === "resolve";
    const old = thread?.status;
    if (
      !create &&
      (revision !== thread.revision || (resolve && old === "resolved"))
    )
      throw new AppError(
        409,
        "This request changed. Review the latest messages before sending again.",
      );
    if (old === "resolved" && now - thread.resolvedAt >= 30 * day)
      throw new AppError(409, "This request is closed. Start a new request.");
    if (create || old === "resolved") {
      if (
        (await Request.countDocuments({
          owner,
          status: { $in: ["needs", "waiting"] },
        }).session(session)) >= 5
      )
        throw new AppError(
          422,
          "There are already five open requests. Resolve one before opening another.",
        );
    }
    if (create) {
      const location = reference
        ? await lookup(reference, false, session)
        : undefined;
      if (reference && !location)
        throw new AppError(
          400,
          "That location is unavailable. Change or remove it.",
        );
      thread = new Request({
        owner,
        subject,
        reference: location,
        revision: 0,
      });
    }
    const status = resolve ? "resolved" : req.admin ? "waiting" : "needs";
    thread.set({
      status,
      updated: now,
      revision: thread.revision + 1,
      lastBy: req.admin ? "admin" : "student",
      waitingSince:
        status === "needs" ? (thread.waitingSince ?? now) : undefined,
      resolvedAt: resolve ? now : undefined,
      expires: resolve ? new Date(+now + 60 * day) : undefined,
    });
    await thread.save({ session });
    await helpUpdate(thread, version, session);
    await Message.create(
      [
        {
          request: thread._id,
          actor,
          admin: req.admin?.userId,
          action,
          key,
          referenceCode: reference?.code,
          text,
          revision: thread.revision,
          at: now,
        },
      ],
      { session },
    );
    return { id: thread._id, alert: status === "needs" && old !== "needs" };
  });
  if (result.alert) void alertAdmins().catch(() => {});
  res.json({ id: result.id });
};
