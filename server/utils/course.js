import { parse } from "parse5";

export const normalizeCourseCode = (code) => {
  if (!code) return "";
  return code.toString().toUpperCase().replace(/\s+/g, "");
};

import { createRequire } from "node:module";
import courselist from "../modules/course/legacy-course-titles.js";

const require = createRequire(import.meta.url);

// Use full normalized keys. A longer code must never inherit the last
// three digits of an unrelated legacy course.
const titles = new Map();
export const courseCatalogue = Object.freeze(
  require("../modules/course/course-titles.json"),
);
for (const source of [courselist, courseCatalogue]) {
  for (const [raw, name] of Object.entries(source)) {
    const code = normalizeCourseCode(raw);
    if (code && typeof name === "string" && name.trim())
      titles.set(code, name.trim());
  }
}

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

// Traverse in document order without recursive calls on portal input.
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
 * Parses course allotments from the IITG Academic Portal HTML.
 * Supports parsing a specific student's courses or all student allotments at once.
 *
 * @param {string} htmlData - Raw HTML string from the academic portal
 * @param {string|number} [rollNumber] - Optional. If provided, returns only this student's courses.
 * @returns {Array<{original: string, normalized: string}>|Object<string, string[]>}
 *          If rollNumber is provided, returns Array of course objects.
 *          If no rollNumber, returns object mapping student roll to array of normalized course codes.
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
