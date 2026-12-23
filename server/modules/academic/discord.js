import { indianTime, toISTDateString } from "../../config/academic.js";
import { reminderList } from "./reminders.js";
import { Delivery } from "../notifications/outbox.js";

export function discordMessage(due, origin, day) {
  const lines = ["**CourseHub · " + day + " · Due today (IST)**"];
  for (const { term, id, title } of due) {
    const url = new URL("/admin/semester", origin);
    url.search = new URLSearchParams({ term, task: id });
    lines.push(`[${title}](${url}) · ${term}`);
  }
  const summary = new URL("/admin/semester", origin);
  const content = lines.join("\n");
  return {
    content:
      content.length <= 2000
        ? content
        : `${lines[0]}\n[Review all ${due.length} tasks](${summary})`,
  };
}

// Keep the original day key so a rollout cannot resend a confirmed reminder
export async function scheduleSemester(day) {
  const prior = await Delivery.findById(day).lean();
  if (prior?.kind || prior?.status === "sent") return;
  const start = indianTime(day, "09:00");
  const deadline = new Date(+indianTime(day) + 86400000);
  let due = start;
  if (prior?.status === "retry" && prior.retryAt > due) due = prior.retryAt;
  if (prior?.status === "sending" && prior.attemptedAt)
    due = new Date(Math.max(+due, +prior.attemptedAt + 120000));
  const fields = {
    kind: "semester",
    status: "queued",
    due,
    deadline,
    attempts: 0,
  };
  if (prior) {
    await Delivery.updateOne(
      { _id: day, kind: null, status: prior.status },
      { $set: fields, $unset: { retryAt: 1 } },
    );
  } else {
    await Delivery.updateOne(
      { _id: day },
      { $setOnInsert: fields },
      { upsert: true },
    );
  }
}

export async function semesterMessage(day, origin, now) {
  if (toISTDateString(now) !== day) return;
  const { due } = await reminderList(undefined, now);
  if (due.length) return discordMessage(due, origin, day);
}
