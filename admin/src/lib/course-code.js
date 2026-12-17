export const normalizeCourseCode = (code) =>
  code.toUpperCase().replace(/\s+/g, "");
