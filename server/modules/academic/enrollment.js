import { preparePages, publicationRecord } from "../operations/semester.js";
import { atomic, operation, person } from "../operations/record.js";
import { setImmediate as yieldToRequests } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { examLookup } from "../event/timetable.js";
import {
  academicTerm,
  termId,
  sessions,
  windows,
} from "../../config/academic.js";
import { Edition } from "../course/registrations.js";
import { aliasesFor } from "../course/alias.js";
import { provisionRegistrations } from "../course/registered-catalogue.js";
import { normalizeCourseCode } from "../../utils/course.js";
import logger from "../../utils/logger.js";
import { check, period, fingerprint } from "./validate.js";
import { readTerm, stale, publication } from "./store.js";
import { refreshAcademicData } from "./calendar.js";

// Check other terms only for the students losing a registration
async function retainedGrants(drops, term, active, canonical) {
  const affected = new Map();
  for (const row of drops) {
    if (!canonical(row.course)) {
      row.access = "Course retired";
      continue;
    }
    const roll = "r" + row.roll;
    if (!affected.has(roll)) affected.set(roll, new Map());
    affected.get(roll).set(row.course, row);
    row.access = "No other registration";
  }
  if (!affected.size) return;
  function mark(roll, codes) {
    const courses = affected.get(roll);
    if (!courses) return;
    for (const code of codes) {
      const row = courses.get(canonical(code));
      if (row) row.access = "Kept through another term";
    }
  }
  const other = (record) => termId(record) !== term && termId(record) <= active;
  const regular = {
    session: { $in: sessions },
    year: { $lte: Number(active.slice(0, 4)) },
  };
  // An individual refresh only needs that student's history
  const fields = { year: 1, session: 1 };
  if (affected.size === 1)
    fields["students." + affected.keys().next().value] = 1;
  else fields.students = 1;
  for await (const record of Edition.find(regular)
    .select(fields)
    .lean()
    .cursor({ batchSize: 1 })) {
    if (!other(record)) continue;
    for (const roll of affected.keys()) {
      const codes = record.students?.[roll];
      if (codes) mark(roll, codes);
    }
  }
}

// Compare assignments even when the student kept the same course
async function changedRows(changes, previous, next, canonical) {
  const rows = [];
  const pending = new Map();
  const assigned = Object.keys(previous).length || Object.keys(next).length;
  for (const { roll, course, action, access } of changes) {
    if (rows.length && rows.length % 2000 === 0) await yieldToRequests();
    const row = {
      roll,
      course,
      change: action === "add" ? "Added" : "Dropped",
      ...(access && { access }),
    };
    rows.push(row);
    if (assigned) pending.set("r" + roll + "/" + course, row);
  }
  let processed = 0;
  for (const roll of new Set([
    ...Object.keys(previous),
    ...Object.keys(next),
  ])) {
    if (++processed % 500 === 0) await yieldToRequests();
    const assignments = (values) =>
      new Map((values ?? []).map(([code, id]) => [canonical(code), id]));
    const before = assignments(previous[roll]),
      after = assignments(next[roll]);
    for (const course of new Set([...before.keys(), ...after.keys()])) {
      if (!course || before.get(course) === after.get(course)) continue;
      const row = pending.get(roll + "/" + course);
      const fields = {
        previous: before.get(course) ?? null,
        current: after.get(course) ?? null,
      };
      if (row) Object.assign(row, fields);
      else
        rows.push({
          roll: roll.slice(1),
          course,
          change: "Reassigned",
          ...fields,
        });
    }
  }
  return rows;
}

function examTime(event) {
  if (!event) return "No confirmed time";
  const slot = event.slot ? " (" + event.slot + ")" : "";
  return event.date + " " + event.start + "–" + event.end + slot;
}

async function reviewChanges(rows, timetable, canonical) {
  const lookup = examLookup(timetable ?? {}, canonical);
  const actions = { Added: "add", Dropped: "drop", Reassigned: "reassign" };
  let cleared = 0,
    missing = 0;
  const changes = [];
  for (const { change, ...row } of rows) {
    if (changes.length && changes.length % 2000 === 0) await yieldToRequests();
    if (change === "Reassigned") {
      if (!row.current) cleared++;
      for (const type of windows) {
        const before = lookup(row.course, row.previous, type);
        const after = lookup(row.course, row.current, type);
        if (before && !after) missing++;
        const from = examTime(before),
          to = examTime(after);
        if (from !== to) row[type] = from + " → " + to;
      }
    }
    changes.push({ ...row, action: actions[change] });
  }
  const warnings = [];
  if (cleared)
    warnings.push(
      cleared === 1
        ? "One offering assignment will be cleared."
        : cleared + " offering assignments will be cleared.",
    );
  if (missing)
    warnings.push(
      missing === 1
        ? "One confirmed exam time will disappear."
        : missing + " confirmed exam times will disappear.",
    );
  return { changes, warnings };
}

export async function registrationState(term) {
  const scope = period(term),
    id = scope.session + "/" + scope.year;
  const active = termId(academicTerm());
  check(
    term <= active,
    "Wait until the semester starts before granting access",
  );
  const [old, published, aliases] = await Promise.all([
    Edition.findById(id).lean(),
    readTerm(scope),
    aliasesFor(),
  ]);
  const prior = old?.students ?? {};
  // A full roster repeats each course for many students
  const resolved = new Map();
  const canonical = (code) => {
    if (!resolved.has(code)) {
      const key = normalizeCourseCode(code);
      resolved.set(code, aliases.has(key) ? aliases.get(key)?.code : key);
    }
    return resolved.get(code);
  };
  // Retired aliases resolve to null
  // Keep each original code distinct for historical comparisons and drops
  const storedCode = (code) => canonical(code) || normalizeCourseCode(code);
  return {
    term,
    scope,
    id,
    active,
    old,
    prior,
    published,
    canonical,
    storedCode,
  };
}

export async function enrollment(req, term, kind, rows, options) {
  const state = await registrationState(term);
  const { active, old, prior, published, canonical, storedCode } = state;
  const full = kind === "registrations";
  const students = full ? {} : structuredClone(prior),
    assignments = full ? {} : structuredClone(old?.offerings ?? {});
  const offerings = new Map(
    (published?.current?.offerings ?? []).map((o) => [o.offeringId, o.code]),
  );
  const seen = new Set(),
    proof = [];
  // Let course requests run between chunks of a full registration export
  let processed = 0;
  for (const row of rows) {
    if (++processed % 2000 === 0) await yieldToRequests();
    const roll = "r" + row.roll,
      code =
        !full && row.action === "drop"
          ? storedCode(row.course)
          : canonical(row.course);
    check(
      /^[1-9]\d{8}$/.test(row.roll) && code && !code.includes("SA"),
      "Check the roll, retired code or excluded SA entry",
    );
    const pair = roll + "/" + code;
    check(!seen.has(pair), "Duplicate registration");
    seen.add(pair);
    const list = (students[roll] ??= []);
    if (full || row.action === "add") {
      check(
        full || !list.some((c) => canonical(c) === code),
        "Enrollment already exists",
      );
      list.push(code);
      if (row.offeringId) {
        check(
          canonical(offerings.get(row.offeringId)) === code,
          "Offering does not match the course",
        );
        (assignments[roll] ??= []).push([code, row.offeringId]);
      }
    } else {
      check(
        row.action === "drop" && list.some((c) => storedCode(c) === code),
        "Check the correction and prior registration",
      );
      students[roll] = list.filter((c) => storedCode(c) !== code);
      if (assignments[roll])
        assignments[roll] = assignments[roll].filter(
          ([c]) => storedCode(c) !== code,
        );
    }
    if (!full) {
      check(row.evidenceRef, "A correction needs a reference");
      proof.push(row.evidenceRef);
    }
  }
  const count = Object.keys(students).length;
  if (full) {
    check(
      options.complete === true &&
        Number(options.rolls) === count &&
        Number(options.entries) === rows.length,
      "Confirm the full export and match the issuer's student and enrollment totals",
    );
    for (const [roll, list] of Object.entries(prior)) {
      if (!list.length) students[roll] ??= [];
      check(
        students[roll],
        "Missing student. Check completeness or confirm a final drop separately using the original registration code.",
      );
    }
  }
  check(
    !old?.source?.asOf || options.asOf >= old.source.asOf,
    "An older snapshot cannot replace newer corrections",
  );
  const diff = await compareRegistrations(state, students, assignments, proof);
  const { changed, drops, reassigned } = diff;
  const unchanged =
    old &&
    !(full && old.portal) &&
    (!full || old.source?.lastFull === options.asOf) &&
    fingerprint(students) === fingerprint(old.students) &&
    fingerprint(assignments) === fingerprint(old.offerings ?? {}) &&
    options.asOf === old.source?.asOf;
  const revision = fingerprint([
    String(req.admin._id),
    term,
    kind,
    options.source,
    options.asOf,
    active,
    old?.version,
    old?.source?.revision,
    published?.version,
    prior,
    students,
    assignments,
    proof,
    changed,
  ]);
  await yieldToRequests();
  if (!options.revision)
    return {
      revision,
      count,
      entries: rows.length,
      drops,
      reassigned,
      ...(await reviewChanges(changed, published?.current, canonical)),
    };
  if (options.revision !== revision) throw stale();
  check(
    !drops || options.confirmDrops === true,
    "Review and confirm the removals",
  );
  if (unchanged) return { version: old.version, unchanged: true };
  const source = publication(req, kind, {
    source: options.source,
    asOf: options.asOf,
    lastFull: full ? options.asOf : (old?.source?.lastFull ?? null),
    entries: rows.length,
    drops,
    proof,
    revision,
    count,
  });
  const op = operation(
    person(req.admin),
    full ? "Registrations updated" : "Registrations corrected",
    term,
    {
      term,
      bulk: true,
      batch: true,
    },
  );

  return publishRegistrations(state, diff, {
    op,
    source,
    students,
    assignments,
    portal: full ? null : old?.portal,
  });
}

export async function compareRegistrations(
  state,
  students,
  assignments,
  proof = [],
  selected,
) {
  const { term, active, prior, old, canonical, storedCode } = state;
  let processed = 0;
  const changes = [],
    codes = new Set();
  for (const [roll, list] of selected
    ? [[selected, students[selected] ?? []]]
    : Object.entries(students)) {
    if (++processed % 500 === 0) await yieldToRequests();
    list.sort();
    const previous = new Set(
      (prior[roll] ?? []).map(storedCode).filter(Boolean),
    );
    for (const code of list) {
      const current = canonical(code);
      if (!current) {
        previous.delete(storedCode(code));
        continue;
      }
      codes.add(current);
      if (!previous.delete(current))
        changes.push({ roll: roll.slice(1), course: current, action: "add" });
    }
    for (const code of previous)
      changes.push({ roll: roll.slice(1), course: code, action: "drop" });
  }
  check(
    Buffer.byteLength(JSON.stringify([students, assignments, proof])) <=
      12 * 1024 * 1024,
    "Snapshot exceeds 12 MiB",
    413,
  );
  const removals = changes.filter((r) => r.action === "drop");
  const drops = removals.length;
  if (drops) await retainedGrants(removals, term, active, canonical);
  if (drops) changes.sort((a, b) => b.action.localeCompare(a.action));
  await yieldToRequests();

  const scoped = (values) =>
    selected ? { [selected]: values?.[selected] } : (values ?? {});
  const changed = await changedRows(
    changes,
    scoped(old?.offerings),
    scoped(assignments),
    storedCode,
  );
  const reassigned = changed.length - changes.length;

  return { changed, codes, reassigned, drops, added: changes.length - drops };
}

export async function publishRegistrations(
  state,
  diff,
  { op, source, students, assignments, portal, finish },
) {
  const { active, scope, id, old, published } = state;
  const { changed, codes, added, drops, reassigned } = diff;
  const { entries, count, asOf } = source;
  const pages = await preparePages(changed, 400);
  // Separate source checks from student list invalidation
  const version = old?.version && !changed.length ? old.version : randomUUID();
  // Checking an unchanged or missing student isn't a new correction
  const checked = source.kind === "refresh" && !changed.length;
  try {
    await atomic(async (session) => {
      if (
        termId(academicTerm()) !== active ||
        (await readTerm(scope).select("version").session(session))?.version !==
          published?.version
      )
        throw stale();
      const result = await Edition.updateOne(
        {
          _id: id,
          version: old?.version ?? null,
          "source.revision": old?.source?.revision ?? null,
        },
        {
          $set: {
            ...scope,
            version,
            students,
            offerings: assignments,
            portal,
            verifiedAt: checked ? old?.verifiedAt : new Date(),
            source: checked
              ? { ...old?.source, revision: source.revision }
              : source,
          },
        },
        { session, upsert: !old },
      );
      if (!result.matchedCount && !result.upsertedCount) throw stale();
      if (codes.size && changed.length)
        await provisionRegistrations(codes, scope.year, op, session);
      await publicationRecord(
        session,
        op,
        pages,
        version,
        {
          added,
          dropped: drops,
          reassigned,
          entries,
          students: count,
        },
        { asOf },
      );
      await finish?.(session);
    });
  } catch (error) {
    if (error.code === 11000) throw stale();
    throw error;
  }
  // Publication has committed and the regular metadata refresh can retry
  await refreshAcademicData().catch(() =>
    logger.warn("Academic refresh failed"),
  );
  return { version, count, drops };
}
