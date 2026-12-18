import { normalizeCode } from "./user-courses";

// An empty array is a loaded, empty course. A missing tree is metadata only.
export function findCachedCourse(courses, code) {
  const key = normalizeCode(code);
  if (!key || !Array.isArray(courses)) return null;
  return (
    courses.findLast(
      (item) =>
        (normalizeCode(item?.code) === key ||
          normalizeCode(item?.requestedCode) === key) &&
        Array.isArray(item.children),
    ) ?? null
  );
}

export function withoutCourses(courses, codes) {
  const keys = new Set(codes.map(normalizeCode).filter(Boolean));
  if (!keys.size) return courses;
  const next = courses.filter(
    (course) => !keys.has(normalizeCode(course?.code)),
  );
  return next.length === courses.length ? courses : next;
}
