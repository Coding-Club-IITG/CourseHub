export const normalizeCourseCode = (code) => {
  if (!code) return "";
  return code.toString().toUpperCase().replace(/\s+/g, "");
};

let titles = new Map();

export function installTitles({ names }) {
  titles = new Map(names);
}

export function getCourseTitle(code, stored, catalogue = titles) {
  const title = typeof stored === "string" ? stored.trim() : "";
  if (title && !/^name unavailable$/i.test(title)) return title;
  return catalogue.get(normalizeCourseCode(code)) || "Name Unavailable";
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
