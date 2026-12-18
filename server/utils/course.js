import { parse } from "parse5";

export const normalizeCourseCode = (code) => {
  if (!code) return "";
  return code.toString().toUpperCase().replace(/\s+/g, "");
};

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import courselist from "../modules/course/legacy-course-titles.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load course-titles.json once at server startup
let listJsonMap = {};
try {
  const listRaw = fs.readFileSync(
    path.resolve(__dirname, "../modules/course/course-titles.json"),
    "utf-8",
  );
  const parsed = JSON.parse(listRaw);
  for (const [k, v] of Object.entries(parsed)) {
    if (!k) continue;
    listJsonMap[k.toString().toUpperCase().replace(/\s+/g, "")] = v.trim();
  }
} catch {
  // ignore - listJsonMap stays empty, legacy courselist still works
}

/**
 * Unified course title resolver.
 * Priority:
 *   1. course-titles.json  (modern 4-digit codes like "CS3104L")
 *   2. legacy-course-titles.js legacy 3-digit keys (like "CH 222")
 *   3. "Name Unavailable"
 */
export const getCourseTitle = (code) => {
  if (!code) return "Name Unavailable";
  const norm = normalizeCourseCode(code);

  // 1. Modern course-titles.json lookup
  if (listJsonMap[norm]) return listJsonMap[norm];

  // 2. Legacy 3-digit key fallback (e.g. "CS 03" for old codes)
  const legacy3DigitKey = `${norm.slice(0, 2)} ${norm.slice(-3)}`;
  if (courselist[legacy3DigitKey]) return courselist[legacy3DigitKey];
  if (courselist[norm]) return courselist[norm];

  return "Name Unavailable";
};

export const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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

function* registrationRows(html) {
  for (const row of descendants(parse(html))) {
    if (row.tagName !== "tr") continue;
    let column = 0;
    let roll;
    for (const cell of descendants(row)) {
      if (cell.tagName !== "td") continue;
      column++;
      if (column === 3) roll = cellText(cell);
      if (column === 4) {
        const raw = cellText(cell);
        if (roll && raw && !raw.includes("SA")) yield [roll, raw];
        break;
      }
    }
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
