import { setImmediate as yieldToRequests } from "node:timers/promises";
import { termId } from "../../config/academic.js";
import { columns } from "../academic/validate.js";
import {
  Detail,
  pageSize,
  operation,
  person,
  record,
  expiry,
  Operation,
} from "./record.js";

const keys = {
  calendar: ["scope", "milestone", "startDate"],
  offerings: ["offeringId"],
  events: ["offeringId", "window"],
  exams: ["slot", "type"],
};
const actions = {
  settings: "Semester settings changed",
  restore: "Semester restored",
  calendar: "Calendar published",
  events: "Exam exceptions published",
  slots: "Exam slots published",
  offerings: "Offerings published",
};

function entries(section, data) {
  if (!data) return [];
  if (section === "courses")
    return data.map(([code, slot]) => [code, { code, slot }]);
  if (!keys[section])
    return typeof data === "string" ? [[section, data]] : Object.entries(data);
  const names = columns[section === "exams" ? "slots" : section].split(",");
  return data.map((item) => [
    JSON.stringify(keys[section].map((key) => item[key])),
    Object.fromEntries(
      names.filter((name) => name !== "term").map((name) => [name, item[name]]),
    ),
  ]);
}

export function semesterEdit(req, term, previous, changes, kind) {
  const id = termId(term);
  const op = operation(person(req.admin), actions[kind], id, { term: id });
  const rows = [];
  const offerings = new Map();
  if (changes.events !== undefined) {
    for (const row of previous?.offerings ?? [])
      offerings.set(row.offeringId, row.code);
    for (const row of changes.offerings ?? [])
      offerings.set(row.offeringId, row.code);
  }
  for (const [section, next] of Object.entries(changes)) {
    const old = new Map(entries(section, previous?.[section]));
    const current = new Map(entries(section, next));
    for (const key of new Set([...old.keys(), ...current.keys()])) {
      const before = old.get(key),
        after = current.get(key);
      if (JSON.stringify(before) === JSON.stringify(after)) continue;
      const change =
        before === undefined
          ? "Added"
          : after === undefined
            ? "Removed"
            : "Changed";
      const course =
        after?.code ??
        before?.code ??
        offerings.get(after?.offeringId ?? before?.offeringId);
      rows.push({
        section,
        change,
        course,
        ...(!keys[section] && { item: key }),
        before,
        after,
      });
    }
  }
  return { op, rows };
}

// Bound both the size of a document and the work done per turn
export async function preparePages(rows, limit = pageSize) {
  const pages = [];
  let index = 0,
    page = [],
    bytes = 0;
  function push() {
    pages.push({
      page: index,
      rows: page,
      rolls: [...new Set(page.map((r) => r.roll).filter(Boolean))],
      courses: [...new Set(page.map((r) => r.course).filter(Boolean))],
    });
    index += Math.ceil(page.length / pageSize);
    page = [];
    bytes = 0;
  }
  for (let i = 0; i < rows.length; i++) {
    if (i && i % 2000 === 0) await yieldToRequests();
    const size = Buffer.byteLength(JSON.stringify(rows[i]));
    if (page.length && (page.length === limit || bytes + size > 512 * 1024))
      push();
    bytes += size;
    page.push(rows[i]);
  }
  if (page.length) push();
  return pages;
}

export async function publicationRecord(
  session,
  op,
  pages,
  version,
  counts,
  fields,
) {
  const last = pages.at(-1);
  const total = last ? last.page + Math.ceil(last.rows.length / pageSize) : 0;
  await record(
    session,
    { ...op, batch: false },
    { counts, fields: { ...fields, revision: version, pages: total } },
  );
  if (!pages.length) return;
  // Provisioning may have started this operation before the edition was ready
  const { at } = await Operation.findById(op._id)
    .select("at")
    .session(session)
    .lean();
  const common = { operation: op._id, at, expires: expiry(at) };
  for (let i = 0; i < pages.length; i += 10) {
    const documents = pages
      .slice(i, i + 10)
      .map((page) => ({ ...common, ...page }));
    await Detail.insertMany(documents, { session, ordered: true });
  }
}
