import { randomUUID } from "node:crypto";
import { setImmediate as yieldToRequests } from "node:timers/promises";
import {
  academicTerm,
  termId,
  toISTDateString,
} from "../../config/academic.js";
import { registrationTable } from "../../services/registration-portal.js";
import { operation, person } from "../operations/record.js";
import User from "../user/user.model.js";
import {
  registrationState,
  compareRegistrations,
  publishRegistrations,
} from "./enrollment.js";
import { stale } from "./store.js";
import { check } from "./validate.js";

export const system = { id: "coursehub", name: "CourseHub", role: "System" };

// Compare lost registrations directly so new arrivals cannot mask a partial response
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
    absent = 0,
    lost = 0,
    entries = 0;
  const keys = selected
    ? [selected]
    : new Set([...Object.keys(prior), ...Object.keys(table)]);
  for (const key of keys) {
    if (++processed % 500 === 0) await yieldToRequests();
    const previous = prior[key] ?? [];
    if (previous.length) {
      rolls++;
      pairs += previous.length;
    }
    const incoming = table[key];
    if (!incoming) {
      // A missing student is not evidence of a final withdrawal
      missing[key] = true;
      if (previous.length) absent++;
      lost += previous.length;
      continue;
    }
    delete missing[key];
    entries += incoming.length;
    const codes = new Set(incoming.map(canonical));
    check(
      [...codes].every((code) => code && !code.includes("SA")) &&
        codes.size === incoming.length,
      "Check retired or duplicate registrations",
    );
    for (const raw of previous) if (!codes.has(canonical(raw))) lost++;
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
  if (!selected && old?.source?.lastFull)
    check(
      absent * 10 <= rolls && lost * 10 <= pairs,
      "Unexpected registration loss",
    );
  return {
    students,
    assignments,
    entries,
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
    count: student ? 1 : Object.keys(table).length,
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
        const result = await User.updateOne(
          {
            _id: student._id,
            rollNumber: student.rollNumber,
            disabledAt: null,
          },
          {
            $set: { refreshCoursesRequested: true },
            $unset: { previousCoursesSyncedAt: 1, historyTerm: 1 },
          },
          { session },
        );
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
