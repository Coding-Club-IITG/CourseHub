import { aliasesFor, canonicalCodes } from "./alias.js";
import { provisionCourse } from "./course.service.js";
import Course from "./course.model.js";
import {
  getCourseTitle,
  normalizeCourseCode,
  getCourseCodeCaseInsensitiveRegex,
} from "../../utils/course.js";
import { forEachBatch } from "../../utils/for-each-batch.js";

function indexTitles(courses, aliases) {
  const titles = new Map();
  for (const { code, name } of courses) {
    const key = normalizeCourseCode(code);
    // Fall back to the catalogue title if two records share a code
    if (titles.has(key)) titles.set(key, null);
    else titles.set(key, name);
  }
  return { titles, aliases };
}

export function resolveCourseNames(codes, { titles, aliases }) {
  const keys = canonicalCodes(codes, aliases);
  return Array.from(keys, (code) => ({
    code,
    name: getCourseTitle(code, titles.get(code)),
  }));
}

export async function registeredCatalogue(codes, year, op) {
  const aliases = await aliasesFor(codes);
  const keys = codes ? [...canonicalCodes(codes, aliases)] : [];
  const filter =
    !codes || keys.length > 100
      ? {}
      : { code: { $in: keys.map(getCourseCodeCaseInsensitiveRegex) } };
  const index = indexTitles(
    await Course.find(filter).select("code name").lean(),
    aliases,
  );
  if (year) {
    await forEachBatch(
      keys.filter((code) => !index.titles.has(code)),
      async (code) => {
        const { course } = await provisionCourse(
          code,
          getCourseTitle(code),
          op,
          year,
        );
        index.titles.set(code, course.name);
      },
    );
  }
  return index;
}
