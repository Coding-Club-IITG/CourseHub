import { findExamDates, formatDates } from "../event/dates.js";
import { Schema, model } from "mongoose";
import { randomUUID } from "node:crypto";
import {
  academicTerm,
  termId,
  indianTime,
  toISTDateString,
} from "../../config/academic.js";
import { defaultStart } from "../../../ui/academic.mjs";
import { seedTitles, eligible } from "../../utils/course.js";
import { validTitle } from "../../utils/content-fields.js";
import { Edition } from "../course/registrations.js";
import {
  Catalogue,
  publication,
  publish,
  readTerm,
  saveTerm,
  stale,
  Term,
} from "./store.js";
import {
  calendarDates,
  verifyCutoff,
  refreshAcademicData,
  milestones,
} from "./calendar.js";
import {
  check,
  columns,
  parseRows,
  period,
  unique,
  fingerprint,
  validateEvents,
  validateOfferings,
  checkTime,
  slotPattern,
  inSession,
} from "./validate.js";
import { enrollment } from "./enrollment.js";

const kinds = [
  "calendar",
  "titles",
  "offerings",
  "events",
  "slots",
  "registrations",
  "corrections",
];
const Part = model(
  "RegistrationPart",
  new Schema({
    _id: String,
    owner: String,
    term: String,
    rows: Schema.Types.Mixed,
    expires: { type: Date, expires: 0 },
  }),
);

export async function stagePart(req, res, rows) {
  const term = req.query.term;
  period(term);
  const entries = parseRows("registrations", rows, term);
  check(
    Buffer.byteLength(JSON.stringify(entries)) < 12 * 1024 * 1024,
    "Part too large",
    413,
  );
  const id = randomUUID();
  await Part.create({
    _id: id,
    owner: String(req.admin._id),
    term,
    rows: entries,
    expires: new Date(Date.now() + 30 * 60000),
  });
  res.json({ id, count: entries.length });
}

async function readParts(req, term, parts) {
  check(
    Array.isArray(parts) &&
      parts.length &&
      parts.length <= 16 &&
      new Set(parts).size === parts.length &&
      parts.every((n) => typeof n === "string"),
    "Choose all registration parts",
  );
  const owner = String(req.admin._id),
    rows = [];
  for (const id of parts) {
    const part = await Part.findOne({
      _id: id,
      owner,
      term,
      expires: { $gt: new Date() },
    }).lean();
    check(part, "Expired or missing part. Upload the complete set again.", 409);
    rows.push(...part.rows);
    check(rows.length <= 150000, "Registration batch too large", 413);
  }
  return rows;
}

export async function overview(req, res) {
  const active = academicTerm(),
    term = req.query.term ?? termId(active),
    scope = period(term);
  const [saved, catalogue, edition, legacy, undated] = await Promise.all([
    readTerm(scope),
    Catalogue.findById("titles").select("meta version").lean(),
    Edition.findById(scope.session + "/" + scope.year)
      .select("verifiedAt source.count source.asOf source.lastFull version")
      .lean(),
    Term.find({
      _id: { $in: ["firstYearDates", "otherDates"].map((g) => term + "/" + g) },
    })
      .select("current.courses current.exams")
      .lean(),
    findExamDates(),
  ]);
  const current = saved?.current ?? {};
  res.set("Cache-Control", "private, no-store").json({
    term,
    active,
    version: saved?.version ?? null,
    previous: !!saved?.previous,
    lastChange: saved?.updatedAt,
    meta: saved?.meta ?? {},
    legacy: legacy.length,
    legacyGroups: legacy.flatMap((r) =>
      (r.current?.courses ?? []).map(([code, slot]) => {
        const row = { group: r._id.split("/").at(-1), code, slot };
        for (const exam of r.current.exams ?? [])
          if (exam.slot === slot)
            row[exam.type] = [exam.date, exam.start, exam.end].join(" ");
        return { midSem: "", endSem: "", ...row };
      }),
    ),
    legacyDates:
      undated && !saved?.current?.dates
        ? {
            first: formatDates(undated.firstYearDates),
            other: formatDates(undated.otherDates),
          }
        : null,
    defaultCutoff: defaultStart(term),
    cutoff: current.cutoff || "",
    dates: current.dates ?? {},
    calendar: current.calendar ?? [],
    catalogue,
    edition,
    coverage: {
      offerings: current.offerings?.length ?? 0,
      unknown: (current.offerings ?? []).filter(
        (o) => o.duration === "unknown" || !o.examSlot,
      ).length,
      events: current.events?.length ?? 0,
      slots: current.exams?.length ?? 0,
    },
    columns,
    milestones,
  });
}

async function references(req, rows, options) {
  const old = await Catalogue.findById("titles").lean();
  const next = new Map(old?.current?.names ?? seedTitles),
    conflicts = [],
    additions = [];
  unique(rows, (r) => r.code);
  for (const { code, name } of rows) {
    check(
      validTitle(name) && !/^name unavailable$/i.test(name),
      "Check the title for " + code,
    );
    const previous = next.get(code);
    if (!previous) {
      additions.push(code);
      next.set(code, name);
    } else if (previous !== name) conflicts.push({ code, previous, name });
  }
  const revision = fingerprint([
    String(req.admin._id),
    options.source,
    options.asOf,
    options.term,
    old?.version,
    rows,
  ]);
  if (!options.revision)
    return {
      revision,
      conflicts,
      additions,
      seed: old ? 0 : seedTitles.length,
      count: rows.length,
    };
  if (options.revision !== revision) throw stale();
  check(
    !options.approved || Array.isArray(options.approved),
    "Review the title changes",
  );
  const approved = new Set(options.approved ?? []);
  for (const c of conflicts)
    if (approved.delete(c.code)) next.set(c.code, c.name);
  check(!approved.size, "Recheck title choices");
  if (old && fingerprint([...next]) === fingerprint(old.current.names))
    return { version: old.version, unchanged: true };
  const result = await publish(
    Catalogue,
    "titles",
    old,
    { names: [...next], codes: old?.current.codes ?? eligible },
    publication(req, "titles", {
      asOf: options.asOf,
      source: options.source,
      term: options.term,
      count: next.size,
      revision,
    }),
  );
  await refreshAcademicData();
  return { version: result.version, count: next.size };
}

function validateSlots(rows, term) {
  unique(rows, (r) => r.slot + "/" + r.type);
  for (const r of rows) {
    check(
      slotPattern.test(r.slot) && ["midSem", "endSem"].includes(r.type),
      "Invalid exam slot",
    );
    checkTime(r, term);
  }
  const ends = new Map(
    rows
      .filter((e) => e.type === "endSem")
      .map((e) => [e.slot, e.date + e.start]),
  );
  for (const r of rows)
    if (r.type === "midSem" && ends.has(r.slot))
      check(
        r.date + r.end <= ends.get(r.slot),
        "Check exam order for " + r.slot,
      );
}

async function academicImport(req, options, rows) {
  const { term, kind, source, asOf } = options,
    scope = period(term);
  check(
    typeof source === "string" &&
      source.trim() &&
      source.length <= 160 &&
      !/[\r\n]/.test(source) &&
      indianTime(asOf) &&
      asOf <= toISTDateString(new Date()),
    "Provide a source and its date",
  );
  if (kind === "registrations" || kind === "corrections")
    return enrollment(req, term, kind, rows, options);
  if (kind === "titles" || kind === "seed")
    return references(req, rows, options);
  const old = await readTerm(scope),
    current = old?.current ?? {};
  let changes = {},
    warnings = [],
    details = [];
  if (kind === "settings") {
    const { cutoff, midSem, endSem } = options;
    check(
      [cutoff, midSem, endSem].every((v) => typeof v === "string"),
      "Check calendar fields",
    );
    verifyCutoff(term, current.cutoff, cutoff);
    const dates = { midSem, endSem };
    for (const v of Object.values(dates))
      check(v === "" || inSession(v, term), "Check exam start dates");
    check(!midSem || !endSem || midSem < endSem, "Check exam order");
    changes = { dates, cutoff };
    details = [
      {
        before: current.cutoff || defaultStart(term),
        after: cutoff || defaultStart(term),
        midSem,
        endSem,
      },
    ];
  } else if (kind === "calendar") {
    const dates = calendarDates(rows, term);
    changes = { calendar: rows, dates: { ...current.dates, ...dates } };
    details = rows;
  } else if (kind === "offerings") {
    validateOfferings(rows);
    changes = { offerings: rows };
    details = rows.filter((r) => !r.examSlot || r.duration === "unknown");
  } else if (kind === "events") {
    changes = { events: rows };
    details = rows;
  } else if (kind === "slots") {
    validateSlots(rows, term);
    changes = { exams: rows };
    details = rows;
  } else if (kind === "restore") {
    check(old?.previous, "No previous semester revision");
    const prior = old.previous;
    verifyCutoff(term, current.cutoff, prior.cutoff || "");
    changes = Object.fromEntries(
      [
        "calendar",
        "dates",
        "cutoff",
        "offerings",
        "events",
        "courses",
        "exams",
        "starts",
      ].map((k) => [k, prior[k] ?? null]),
    );
    warnings.push(
      "This restores the previous calendar and timetable together. Course titles and registrations stay unchanged.",
    );
  } else check(false, "Unknown import");
  const next = { ...current, ...changes };
  validateEvents(
    next.events ?? [],
    next.offerings ?? [],
    term,
    next.exams ?? [],
  );
  if (next.dates?.midSem && next.dates?.endSem)
    check(
      next.dates.midSem < next.dates.endSem,
      "Review the complete exam period",
    );
  const knownSlots = new Set((next.exams ?? []).map((r) => r.slot));
  const missing = (next.offerings ?? []).filter(
    (r) => r.examSlot && !knownSlots.has(r.examSlot),
  );
  if (missing.length)
    warnings.push(missing.length + " offerings have no matching exam slot.");
  if (["offerings", "restore"].includes(kind) && current.offerings?.length) {
    const replacement = next.offerings ?? [];
    const prior = new Map(current.offerings.map((o) => [o.offeringId, o.code]));
    check(
      replacement.every(
        (r) => !prior.has(r.offeringId) || prior.get(r.offeringId) === r.code,
      ),
      "Do not reuse an offering ID for a different course",
    );
    const edition = await Edition.findById(scope.session + "/" + scope.year)
      .select("offerings")
      .lean();
    const ids = new Set(replacement.map((r) => r.offeringId));
    for (const assigned of Object.values(edition?.offerings ?? {}))
      check(
        assigned.every(([, id]) => ids.has(id)),
        "Review student assignments before removing an offering",
      );
  }
  const replaced = kind === "slots" ? "exams" : kind;
  const previousCount = current[replaced]?.length ?? 0;
  if (previousCount)
    warnings.push(
      "Replace the existing " + previousCount + " rows for this dataset.",
    );
  const revision = fingerprint([
    String(req.admin._id),
    term,
    kind,
    source,
    asOf,
    old?.version,
    changes,
  ]);
  if (!options.revision)
    return {
      revision,
      previousCount,
      count: rows.length,
      warnings,
      details,
      changes,
    };
  if (options.revision !== revision) throw stale();
  if (fingerprint(current) === fingerprint(next))
    return { version: old.version, unchanged: true };
  const saved = await saveTerm(req, scope, old, changes, kind, {
    source,
    asOf,
    revision,
    count: rows.length,
  });
  await refreshAcademicData();
  return { version: saved.version };
}

export async function upload(req, res, input) {
  const { term, kind } = req.query;
  period(term);
  check(kinds.includes(kind), "Choose an import type");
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
  res
    .set("Cache-Control", "private, no-store")
    .json(
      await academicImport(
        req,
        { ...options, term, kind },
        parseRows(kind, input, term),
      ),
    );
}
export async function action(req, res) {
  const options = req.body ?? {};
  period(options.term);
  check(
    ["settings", "restore", "seed", "registrations"].includes(options.kind),
    "Choose a semester action",
  );
  const rows =
    options.kind === "registrations"
      ? await readParts(req, options.term, options.parts)
      : [];
  const result = await academicImport(req, options, rows);
  if (result.version && options.kind === "registrations")
    await Part.deleteMany({
      _id: { $in: options.parts },
      owner: String(req.admin._id),
    });
  res.set("Cache-Control", "private, no-store").json(result);
}
