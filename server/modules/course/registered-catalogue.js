import { aliasesFor, canonicalCodes } from "./alias.js";
import { buildYear } from "./course.service.js";
import Course, { FolderModel } from "./course.model.js";
import {
  getCourseTitle,
  normalizeCourseCode,
  getCourseCodeCaseInsensitiveRegex,
} from "../../utils/course.js";
import { record } from "../operations/record.js";
import { stale } from "../academic/store.js";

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

export async function registeredCatalogue(codes, session = null) {
  const aliases = await aliasesFor(codes, session);
  const keys = codes ? [...canonicalCodes(codes, aliases)] : [];
  const filter =
    !codes || keys.length > 100
      ? {}
      : { code: { $in: keys.map(getCourseCodeCaseInsensitiveRegex) } };
  return indexTitles(
    await Course.find(filter).session(session).select("code name").lean(),
    aliases,
  );
}

// Provision only after winning the edition write
export async function provisionRegistrations(codes, year, op, session) {
  const { titles, aliases } = await registeredCatalogue(codes, session);
  const missing = [];
  for (const code of codes) {
    if (aliases.has(code) && aliases.get(code)?.code !== code) throw stale();
    if (!titles.has(code)) missing.push(code);
  }
  for (let i = 0; i < missing.length; i += 100) {
    const folders = [];
    const courses = missing.slice(i, i + 100).map((code) => {
      const nodes = buildYear(String(year), code);
      folders.push(...nodes);
      return { code, name: getCourseTitle(code), children: [nodes.at(-1)._id] };
    });
    await FolderModel.insertMany(folders, { session });
    await Course.insertMany(courses, { session });
  }
  if (missing.length)
    await record(session, op, { counts: { created: missing.length } });
}
