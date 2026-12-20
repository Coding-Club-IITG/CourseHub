import { Summary } from "./models.js";
import { day } from "../help/models.js";

function latest(updated, revision) {
  return {
    updated,
    expires: new Date(+updated + 30 * day),
    revision,
    unread: true,
  };
}

export async function helpUpdate(thread, revision, session) {
  const filter = { owner: thread.owner, kind: "help", source: thread._id };
  const { status, updated } = thread;
  // Keep the status current without notifying students about their own reply
  if (thread.lastBy === "student") {
    if (thread.revision > 1)
      await Summary.updateOne(filter, { $set: { status } }, { session });
    return;
  }
  await Summary.updateOne(
    filter,
    { $set: { ...latest(updated, revision), status } },
    { session, upsert: true },
  );
}
