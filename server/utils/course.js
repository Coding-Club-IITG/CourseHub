export const normalizeCourseCode = (code) => {
  if (!code) return "";
  return code.toString().toUpperCase().replace(/\s+/g, "");
};

import { createRequire } from "node:module";
import courselist from "../modules/course/legacy-course-titles.js";

const require = createRequire(import.meta.url);

// Courses can share the last three digits, so match the full code
const bundle = require("../modules/course/course-titles.json");
export const seedTitles = [
  ...new Map(
    Object.entries({ ...courselist, ...bundle }).map(([code, name]) => [
      normalizeCourseCode(code),
      name.trim(),
    ]),
  ),
];
export const eligible = Object.keys(bundle);
let titles = new Map(seedTitles);
let provisionable = eligible;
export function installTitles({ names, codes }) {
  titles = new Map(names);
  provisionable = codes;
}
export const catalogueRows = () =>
  provisionable.map((code) => [code, titles.get(normalizeCourseCode(code))]);
export function getCourseTitle(code, stored) {
  const title = typeof stored === "string" ? stored.trim() : "";
  if (title && !/^name unavailable$/i.test(title)) return title;
  return titles.get(normalizeCourseCode(code)) || "Name Unavailable";
}

export function courseLabel(course) {
  const code = normalizeCourseCode(course.code);
  return { ...course, code, name: getCourseTitle(code, course.name) };
}

export const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getCourseCodeCaseInsensitiveRegex = (code) => {
  const normalizedCode = normalizeCourseCode(code);
  return new RegExp(`^${escapeRegex(normalizedCode)}$`, "i");
};
