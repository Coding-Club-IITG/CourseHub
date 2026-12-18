import { parse } from "parse5";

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

// Walk the portal HTML in order without recursing through nested tags
function* descendants(root) {
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    yield node;
    const children = node.childNodes;
    if (children) {
      for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
    }
  }
}

function cellText(cell) {
  let value = "";
  for (const node of descendants(cell)) {
    if (node.nodeName === "#text") value += node.value;
  }
  return value.trim();
}

export function* registrationRows(html, strict = false) {
  for (const row of descendants(parse(html))) {
    if (row.tagName !== "tr") continue;
    let column = 0;
    let roll;
    for (const cell of row.childNodes) {
      if (cell.tagName !== "td") continue;
      column++;
      if (column === 3) roll = cellText(cell);
      if (column === 4) {
        const raw = cellText(cell);
        if (strict && (!roll || !raw))
          throw new Error("Incomplete registration row");
        if (roll && raw && !raw.includes("SA")) yield [roll, raw];
        break;
      }
    }
    if (strict && column && column < 4)
      throw new Error("Incomplete registration row");
  }
}

/**
 * Omit the roll number to group normalized course codes by student
 * @param {string} htmlData
 * @param {string|number} [rollNumber]
 * @returns {Array<{original: string, normalized: string}>|Object<string, string[]>}
 */
export const parseCourseAllotmentsFromHtml = (htmlData, rollNumber = null) => {
  const target = rollNumber == null ? null : String(rollNumber).trim();
  const courses = [];
  const groups = new Map();
  for (const [roll, original] of registrationRows(htmlData)) {
    if (target !== null) {
      if (roll === target)
        courses.push({ original, normalized: normalizeCourseCode(original) });
      continue;
    }

    const number = parseInt(roll);
    if (Number.isNaN(number)) continue;
    if (!groups.has(number)) groups.set(number, new Set());
    groups.get(number).add(normalizeCourseCode(original));
  }
  if (target !== null) return courses;
  return Object.fromEntries(
    Array.from(groups, ([number, codes]) => [number, [...codes]]),
  );
};
