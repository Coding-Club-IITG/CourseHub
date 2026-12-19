import AppError from "./app-error.js";
import { normalizeCourseCode } from "./course.js";

export const coursePattern = /^[A-Z0-9][A-Z0-9._+-]{0,63}$/;
export const validTitle = (name) =>
  Boolean(
    name &&
    name.trim() === name &&
    name.length <= 256 &&
    !/[\u0000-\u001f\u007f]/.test(name),
  );

export function courseCode(raw) {
  const code = typeof raw === "string" ? normalizeCourseCode(raw) : "";
  if (!coursePattern.test(code)) throw new AppError(400, "Invalid course code");
  return code;
}
export function courseInput(rawCode, rawName) {
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (!validTitle(name)) throw new AppError(400, "Invalid course title");
  return { code: courseCode(rawCode), name };
}
export function folderName(raw) {
  const name =
    typeof raw === "string"
      ? raw.normalize("NFKC").trim().replace(/\s+/g, " ")
      : "";
  if (
    !name ||
    name.length > 200 ||
    [".", ".."].includes(name) ||
    /[\\/:*?"<>|\x00-\x1f]/.test(name)
  )
    throw new AppError(400, "Invalid folder name");
  return name;
}

export const distinctIds = (ids) =>
  Array.isArray(ids) &&
  ids.every(Boolean) &&
  new Set(ids.map(String)).size === ids.length;
export function validateChanges(schema) {
  schema.pre(["updateOne", "updateMany", "findOneAndUpdate"], function () {
    this.setOptions({ runValidators: true });
  });
}
