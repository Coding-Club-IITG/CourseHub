const normalizeCourseCacheCode = (code) =>
  code?.toString()?.replace(/\s+/g, "")?.toLowerCase() || "";

const getTreeSize = (course) =>
  Array.isArray(course?.children) ? course.children.length : -1;

export const hasUsableCourseTree = (course) =>
  Array.isArray(course?.children) && course.children.length > 0;

export const findCachedCourse = (courses, code) => {
  if (!Array.isArray(courses)) return null;

  const normalizedCode = normalizeCourseCacheCode(code);
  if (!normalizedCode) return null;

  const matches = courses.filter(
    (course) => normalizeCourseCacheCode(course?.code) === normalizedCode,
  );
  if (matches.length === 0) return null;

  const bestMatch = matches.reduce((best, current) =>
    getTreeSize(current) >= getTreeSize(best) ? current : best,
  );

  return hasUsableCourseTree(bestMatch) ? bestMatch : null;
};
