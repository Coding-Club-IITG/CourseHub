import { randomUUID } from "node:crypto";
import { setImmediate as yieldToRequests } from "node:timers/promises";
import { adjacentTerm } from "../../../ui/academic.mjs";
import {
  academicTerm,
  termId,
  toISTDateString,
} from "../../config/academic.js";
import { registrationTable } from "../../services/registration-portal.js";
import { Edition } from "../course/registrations.js";
import { operation, person } from "../operations/record.js";
import { requestCourseRefresh } from "../user/user.model.js";
import {
  registrationState,
  compareRegistrations,
  publishRegistrations,
} from "./enrollment.js";
import { stale } from "./store.js";
import { check } from "./validate.js";

export const system = { id: "coursehub", name: "CourseHub", role: "System" };

// Before the first full check, compare only totals across semesters
async function previousCoverage(term) {
  const [year, session] = adjacentTerm(term, -1).split("/");
  const [coverage] = await Edition.aggregate([
    {
      $match: {
        _id: session + "/" + year,
        // Legacy editions predate the full-roster marker
        $or: [
          { "source.lastFull": { $ne: null } },
          { "source.revision": { $exists: false } },
        ],
      },
    },
    { $project: { rows: { $objectToArray: "$students" } } },
    {
      $project: {
        students: { $size: "$rows" },
        entries: {
          $sum: {
            $map: { input: "$rows", as: "row", in: { $size: "$$row.v" } },
          },
        },
      },
    },
  ]);
  return coverage;
}

// Both refresh paths read the full report, even when only one student can change
async function reconcile(state, table, selected) {
  const { prior, old, canonical, published } = state;
  const students = { ...prior };
  const assignments = { ...old?.offerings };
  const missing = selected ? { ...old?.portal?.missing } : {};
  const offerings = new Map(
    (published?.current?.offerings ?? []).map((o) => [
      o.offeringId,
      canonical(o.code),
    ]),
  );
  let processed = 0,
    rolls = 0,
    pairs = 0,
    withoutCourses = 0,
    lost = 0,
    count = 0,
    entries = 0;
  const incomingKeys = Object.keys(table);
  const keys = new Set([...Object.keys(prior), ...incomingKeys]);
  if (selected) keys.add(selected);
  for (const key of keys) {
    if (++processed % 500 === 0) await yieldToRequests();
    const previous = prior[key] ?? [];
    const incoming = table[key];
    if (previous.length) {
      rolls++;
      pairs += previous.length;
      if (!incoming?.length) withoutCourses++;
    }
    if (!incoming) {
      // A missing student is not evidence of a final withdrawal
      if (!selected || key === selected) missing[key] = true;
      lost += previous.length;
      continue;
    }
    if (incoming.length) count++;
    entries += incoming.length;
    const codes = new Set(incoming.map(canonical));
    check(
      [...codes].every((code) => code && !code.includes("SA")) &&
        codes.size === incoming.length,
      "Check retired or duplicate registrations",
    );
    for (const raw of previous) if (!codes.has(canonical(raw))) lost++;
    if (selected && selected !== key) continue;
    delete missing[key];
    students[key] = [...codes];
    if (assignments[key]) {
      const retained = [];
      for (const [raw, id] of assignments[key]) {
        const code = canonical(raw);
        if (!codes.has(code)) continue;
        if (offerings.get(id) !== code) throw stale();
        retained.push([code, id]);
      }
      if (retained.length) assignments[key] = retained;
      else delete assignments[key];
    }
  }
  if (old?.source?.lastFull) {
    check(
      withoutCourses * 10 <= rolls && lost * 10 <= pairs,
      "Unexpected registration loss",
    );
  } else {
    const baseline = await previousCoverage(state.term);
    check(
      baseline?.students > 0 &&
        baseline.entries > 0 &&
        count * 2 >= baseline.students &&
        entries * 2 >= baseline.entries,
      "Incomplete registration coverage",
    );
  }
  return {
    students,
    assignments,
    count: selected ? 1 : count,
    entries: selected ? (table[selected]?.length ?? 0) : entries,
    portal: { full: !selected || !!old?.portal?.full, missing },
  };
}

export async function syncRegistrations({
  term,
  student,
  admin,
  finish,
  signal,
}) {
  if (termId(academicTerm()) !== term) throw stale();
  const state = await registrationState(term);
  const { old } = state;
  const selected = student && "r" + student.rollNumber;
  const actor = student ? person(admin) : system;
  const table = await registrationTable(
    term,
    old?.source?.revision ?? old?.version,
  );
  signal?.throwIfAborted();
  const next = await reconcile(state, table, selected);
  const diff = await compareRegistrations(
    state,
    next.students,
    next.assignments,
    [],
    selected,
  );
  const changed = diff.changed.length > 0;
  const action = changed ? "Registrations refreshed" : "Registrations checked";
  const op = operation(actor, action, student?.name ?? term, {
    term,
    affected: student && person(student),
    batch: true,
    bulk: !student,
  });
  const asOf = toISTDateString();
  const source = {
    kind: student ? "refresh" : "sync",
    source: "IITG",
    by: actor.id,
    at: new Date(),
    asOf,
    lastFull: student ? (old?.source?.lastFull ?? null) : asOf,
    count: next.count,
    entries: next.entries,
    drops: diff.drops,
    revision: randomUUID(),
  };
  await publishRegistrations(state, diff, {
    ...next,
    op,
    source,
    async finish(session) {
      if (student) {
        const result = await requestCourseRefresh(student, session);
        if (!result.matchedCount) throw stale();
      }
      signal?.throwIfAborted();
      await finish?.(session);
    },
  });
  return {
    added: diff.added,
    dropped: diff.drops,
    missing: !!selected && !table[selected],
  };
}
