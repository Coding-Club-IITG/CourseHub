import { Types } from "mongoose";
import { Operation, Detail, words } from "./record.js";
import { indianTime } from "../../config/academic.js";
import { courseCode } from "../../utils/content-fields.js";
import { escapeRegex } from "../../utils/course.js";
import AppError from "../../utils/app-error.js";

export const pageSize = 40;
const order = { at: -1, _id: -1 };
const projection =
  "at expires action actor affected target courses term counts completed cleaned fields";
const scopes = {
  all: ["performer", "person", "material"],
  actor: ["performer"],
  affected: ["person"],
  material: ["material"],
};
export function check(condition) {
  if (!condition) throw new AppError(400, "Check the Operations filters.");
}

export function objectId(value) {
  check(typeof value === "string" && /^[a-f0-9]{24}$/.test(value));
  return new Types.ObjectId(value);
}
function instant(value) {
  check(
    typeof value === "string" &&
      value.length === 24 &&
      Number.isFinite(Date.parse(value)),
  );
  return new Date(value);
}

export function filters(input = {}) {
  check(input && typeof input === "object" && !Array.isArray(input));
  const {
    query = "",
    scope = "all",
    role,
    action,
    term,
    course,
    from,
    to,
  } = input;
  for (const value of Object.values(input))
    check(typeof value === "string" && value.length <= 240);
  check(Object.hasOwn(scopes, scope));
  const match = {};
  if (action) match.action = action;
  if (term) {
    check(/^20\d\d\/(Jan-May|July-Nov)$/.test(term));
    match.term = term;
  }
  if (role) {
    check(["Admin", "Student", "BR"].includes(role));
    match.$and = [{ $or: [{ "actor.role": role }, { "files.role": role }] }];
  }
  const start = from && indianTime(from),
    end = to && indianTime(to);
  check((!from || start) && (!to || end) && (!start || !end || start <= end));
  if (start || end)
    match.at = {
      ...(start && { $gte: start }),
      ...(end && { $lt: new Date(+end + 86400000) }),
    };
  const code = course && courseCode(course);
  const text = query.trim();
  const roll = /^[1-9]\d{8}$/.test(text) ? text : null;
  const exact = roll && scope !== "material";
  const pieces = words(text);
  check(!text || pieces.length > 0);
  const terms = exact
    ? ["#" + roll]
    : pieces.map((p) => new RegExp("^" + escapeRegex(p)));
  const local = [];
  if (code) local.push({ courses: code });
  const search = (keys) => ({
    $or: keys.map((key) => ({ [key]: { $all: terms } })),
  });
  if (text) local.push(search(scopes[scope]));
  const lookup = {};
  if (code) lookup.course = code;
  if (roll && (scope === "all" || scope === "affected")) lookup.roll = roll;
  if (local.length) {
    const branches = [{ $and: local }];
    if (Object.keys(lookup).length) {
      const academic = { "fields.pages": { $gt: 0 } };
      if (text && !lookup.roll) Object.assign(academic, search(scopes[scope]));
      branches.push(academic);
    }
    match.$or = branches;
  }
  return { match, lookup, scope, role };
}

function range(before, until) {
  const bounds = [{ at: { $lte: until } }, { expires: { $gt: new Date() } }];
  if (before) {
    const at = instant(before.at);
    bounds.push({
      $or: [{ at: { $lt: at } }, { at, _id: { $lt: objectId(before.id) } }],
    });
  }
  return bounds;
}

function cursor(row) {
  return { id: String(row._id), at: row.at.toISOString() };
}

// A roll and a course must refer to the same registration
async function matches(rows, { lookup, scope }) {
  if (!Object.keys(lookup).length) return rows;
  const ids = rows.filter((row) => row.fields?.pages).map((row) => row._id);
  if (!ids.length) return rows;
  const found = await Detail.aggregate([
    {
      $match: {
        operation: { $in: ids },
        expires: { $gt: new Date() },
        ...(lookup.roll && { rolls: lookup.roll }),
        ...(lookup.course && { courses: lookup.course }),
        rows: { $elemMatch: lookup },
      },
    },
    { $group: { _id: "$operation", page: { $min: "$page" } } },
  ]);
  const pages = new Map(found.map((row) => [String(row._id), row.page]));
  return rows.filter((row) => {
    if (!row.fields?.pages) return true;
    const page = pages.get(String(row._id));
    if (page !== undefined) {
      row.matchPage = page;
      return true;
    }
    return (
      (!lookup.course || row.courses?.includes(lookup.course)) &&
      (!lookup.roll ||
        row.affected?.roll === lookup.roll ||
        (scope === "all" && row.actor.roll === lookup.roll))
    );
  });
}

export async function* entries(
  criteria,
  {
    before,
    until = new Date(),
    ids,
    details = false,
    stopped = () => false,
  } = {},
) {
  while (!stopped()) {
    const clauses = [criteria.match, ...range(before, until)];
    if (ids) clauses.push({ _id: { $in: ids } });
    const rows = await Operation.find({ $and: clauses })
      .select(projection + (details ? " files" : ""))
      .sort(order)
      .limit(pageSize + 1)
      .lean();
    for (const row of await matches(rows, criteria)) {
      if (stopped()) return;
      if (row.expires > new Date()) yield row;
    }
    if (ids || rows.length <= pageSize) return;
    before = cursor(rows.at(-1));
  }
}

export function visible(row, withFiles = false) {
  const {
    action,
    actor,
    affected,
    target,
    courses,
    term,
    at,
    completed,
    cleaned,
    counts,
    fields,
  } = row;
  const { pages, ...values } = fields ?? {};
  return {
    action,
    actor,
    affected,
    target,
    courses,
    term,
    at,
    completed,
    cleaned,
    counts,
    fields: values,
    ...(withFiles && {
      files: row.files?.map(({ name, result, feedback, at, role }) => ({
        name,
        result,
        feedback,
        at,
        role,
      })),
    }),
  };
}

// One index entry per choice, even when several months of changes are visible
async function choices(field) {
  const rows = await Operation.aggregate([
    { $sort: { [field]: 1, expires: -1 } },
    { $group: { _id: "$" + field, deadline: { $first: "$expires" } } },
    { $match: { deadline: { $gt: new Date() }, _id: { $ne: null } } },
  ]);
  return rows.map(({ _id }) => _id);
}

export async function search(req, res) {
  const { filters: input, before, until, options } = req.body ?? {};
  const criteria = filters(input);
  const horizon = until ? instant(until) : new Date();
  check(horizon <= new Date());
  const result = { items: [], until: horizon, next: null };
  if (options === true) {
    [result.actions, result.terms] = await Promise.all([
      choices("action"),
      choices("term"),
    ]);
  }
  let last;
  for await (const row of entries(criteria, {
    until: horizon,
    before,
    stopped: () => res.destroyed,
  })) {
    if (result.items.length === pageSize) {
      result.next = cursor(last);
      break;
    }
    result.items.push({ id: row._id, expires: row.expires, ...visible(row) });
    last = row;
  }
  res.json(result);
}

export async function detail(req, res) {
  const { id, page, filters: input } = req.body ?? {};
  const criteria = filters(input);
  const rows = entries(criteria, { ids: [objectId(id)], details: true });
  const { value: row } = await rows.next();
  if (!row) throw new AppError(404, "Operation unavailable.");
  const total = row.fields?.pages ?? 0;
  const result = visible(row, true);
  if (total) {
    const span = row.action.startsWith("Registrations ") ? 10 : 1;
    let index = page ?? (row.matchPage ?? 0) * span;
    check(Number.isSafeInteger(index) && index >= 0 && index < total * span);
    const part = await Detail.findOne({
      operation: row._id,
      page: Math.floor(index / span),
      expires: { $gt: new Date() },
    })
      .select("rows")
      .lean();
    if (!part) throw new AppError(404, "Changes unavailable.");
    if (page == null && row.matchPage != null) {
      const hit = part.rows.findIndex((r) =>
        Object.entries(criteria.lookup).every(([k, v]) => r[k] === v),
      );
      if (hit >= 0) index += Math.floor(hit / pageSize);
    }
    const offset = (index % span) * pageSize;
    check(offset < part.rows.length);
    result.rows = part.rows.slice(offset, offset + pageSize);
    result.page = index;
    result.more =
      offset + pageSize < part.rows.length ||
      Math.floor(index / span) + 1 < total;
  }
  if (row.expires <= new Date())
    throw new AppError(404, "Operation unavailable.");
  res.json(result);
}
