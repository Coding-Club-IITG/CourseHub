import Contribution from "../contribution/contribution.model.js";
import { objectId } from "../help/input.js";
import { enqueueHelp } from "./outbox.js";
import { Summary } from "./models.js";
import { day, lockOwner } from "../help/models.js";

function latest(updated, revision) {
  return {
    updated,
    expires: new Date(+updated + 30 * day),
    revision,
    unread: true,
  };
}

export async function helpUpdate(thread, previousStatus, revision, session) {
  const filter = { owner: thread.owner, kind: "help", source: thread._id };
  const { status, updated } = thread;
  // Keep the status current without notifying students about their own reply
  if (thread.lastBy === "student") {
    if (status === "needs" && previousStatus !== "needs")
      await enqueueHelp(thread, session);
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

async function submissionFor(file, session) {
  const submissions = await Contribution.find({ files: file })
    .select("courseCode uploadedBy")
    .session(session)
    .limit(2)
    .lean();
  if (submissions.length === 1) return submissions[0];
}

export async function uploadUpdate(file, decision, session, submission) {
  const sourceRow = submission ?? (await submissionFor(file, session));
  if (!sourceRow || !objectId(sourceRow.uploadedBy)) return;
  const { uploadedBy: owner, courseCode: course, _id: source } = sourceRow;
  const revision = await lockOwner(owner, session);
  if (!revision) return;
  await Summary.updateOne(
    { owner, kind: "upload", source },
    {
      $set: { ...latest(new Date(), revision), course },
      $addToSet: { [decision]: String(file) },
    },
    { session, upsert: true },
  );
}
