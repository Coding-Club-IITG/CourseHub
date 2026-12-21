import { createHash } from "node:crypto";
import AppError from "../../utils/app-error.js";
import { courseCode } from "../../utils/content-fields.js";
import { indianTime, windows, toISTDateString } from "../../config/academic.js";
import columns from "./columns.json" with { type: "json" };
export { columns };
export function check(condition, message, status = 400) {
  if (!condition) throw new AppError(status, message);
}
export function checkSource({ source, asOf }) {
  check(
    typeof source === "string" &&
      source.trim() &&
      source.length <= 160 &&
      !/[\r\n]/.test(source) &&
      typeof asOf === "string" &&
      indianTime(asOf) &&
      asOf <= toISTDateString(new Date()),
    "Provide a source and its date",
  );
}
export function importOptions(req) {
  let options;
  try {
    options = JSON.parse(req.body?.options);
  } catch {
    check(false, "Invalid import options");
  }
  check(
    options && typeof options === "object" && !Array.isArray(options),
    "Missing import options",
  );
  return options;
}
export function fingerprint(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
export function period(id) {
  check(
    typeof id === "string" && /^20\d\d\/(Jan-May|July-Nov)$/.test(id),
    "Choose a regular semester",
  );
  return { year: Number(id.slice(0, 4)), session: id.slice(5) };
}
export function parseRows(kind, rows, term) {
  const keys = columns[kind].split(",");
  const [header, ...data] = rows;
  check(
    (data.length || kind === "events") &&
      header?.length === keys.length &&
      header.every((x, i) => x.trim() === keys[i]),
    "Use the " + kind + " template and include data",
  );
  return data.map((cells, i) => {
    check(
      cells.length === keys.length &&
        cells.every((c) => c.length <= 256 && !/[\u0000-\u001f\ufffd]/.test(c)),
      "Invalid fields on row " + (i + 2),
    );
    const entry = Object.fromEntries(keys.map((k, j) => [k, cells[j].trim()]));
    if (kind === "offerings" && !entry.term) entry.term = term;
    if ("term" in entry)
      check(entry.term === term, "Wrong semester on row " + (i + 2));
    if ("code" in entry) entry.code = courseCode(entry.code);
    if ("course" in entry) entry.course = courseCode(entry.course);
    return entry;
  });
}
export function unique(rows, key) {
  const map = new Map();
  for (const row of rows) {
    const id = key(row);
    check(!map.has(id), "Duplicate or conflicting " + id);
    map.set(id, row);
  }
  return map;
}
export function inSession(date, term) {
  const { year, session } = period(term);
  if (typeof date !== "string") return false;
  const month = Number(date.slice(5, 7));
  return (
    Boolean(indianTime(date)) &&
    Number(date.slice(0, 4)) === year &&
    (session === "Jan-May" ? month <= 5 : month >= 7)
  );
}
export function checkTime(row, term) {
  const { date, start, end } = row;
  check(
    inSession(date, term) &&
      indianTime(date, start) &&
      indianTime(date, end) &&
      start < end,
    "Check exam date and time for " + (row.slot || row.offeringId),
  );
}
export const slotPattern = /^[A-Z0-9][A-Z0-9._+-]{0,23}$/;
function offeringScope(r) {
  return [
    r.term,
    r.code,
    r.programme,
    r.semester,
    r.department,
    r.specialization,
    r.section,
  ];
}

export function validateOfferings(rows, previous) {
  const scope = (r) => JSON.stringify(offeringScope(r));
  const published = new Map(
    (previous ?? []).map((r) => [scope(r), r.offeringId]),
  );
  unique(rows, scope);
  for (const row of rows) {
    // Keep assignments and exceptions attached when a slot or duration changes
    const generated = fingerprint(offeringScope(row)).slice(0, 16);
    if (!row.offeringId || row.offeringId === generated)
      row.offeringId = published.get(scope(row)) || generated;
    row.duration ||= "unknown";
    check(
      /^[A-Za-z0-9_-]{1,64}$/.test(row.offeringId) &&
        ["full", "pre", "post", "unknown"].includes(row.duration),
      "Check offering ID and duration for " + row.code,
    );
    check(
      !row.examSlot || slotPattern.test(row.examSlot),
      "Invalid exam slot for " + row.code,
    );
  }
  unique(rows, (r) => r.offeringId);
}
export function validateEvents(rows, offerings, term, slots) {
  const validSlots = new Set(slots.map((s) => s.slot + "/" + s.type));
  const ids = new Set(offerings.map((o) => o.offeringId));
  unique(rows, (r) => r.offeringId + "/" + r.window);
  for (const row of rows) {
    check(
      ids.has(row.offeringId) && windows.includes(row.window),
      "Unknown offering or exam window",
    );
    const explicit = row.date || row.start || row.end;
    if (row.status === "scheduled") {
      if (explicit) {
        check(
          !row.slot && row.start && row.end,
          "Give a slot or a complete time",
        );
        checkTime(row, term);
      } else
        check(
          validSlots.has(row.slot + "/" + row.window),
          "Missing published time for " + row.slot,
        );
    } else
      check(
        ["none", "unknown"].includes(row.status) && !explicit && !row.slot,
        "Invalid exam status or unexpected time",
      );
  }
}
