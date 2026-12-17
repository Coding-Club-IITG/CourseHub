import { sanitizeCourseCache } from "./course-cache";

const ALL_COURSES_KEY = "AllCourses";
const LOCAL_COURSES_KEY = "LocalCourses";

const normalizeCourseCode = (code) =>
  code?.toString()?.replace(/\s+/g, "")?.toLowerCase() || "";

const sanitizeLocalCourses = (courses) => {
  if (!Array.isArray(courses)) return [];
  const byCode = new Map();
  for (const course of courses) {
    if (!course || typeof course !== "object" || !course.code) continue;
    byCode.set(normalizeCourseCode(course.code), course);
  }
  return Array.from(byCode.values());
};

// Accessing a storage object can itself throw when storage is disabled.
function removeCache(storage, key) {
  try {
    globalThis[storage].removeItem(key);
  } catch {
    // The in-memory course list remains usable without a cache.
  }
}

function readCache(storage, key) {
  try {
    return JSON.parse(globalThis[storage].getItem(key));
  } catch (error) {
    if (error instanceof SyntaxError) removeCache(storage, key);
    return null;
  }
}

function writeCache(storage, key, courses) {
  try {
    globalThis[storage].setItem(key, JSON.stringify(courses));
    return true;
  } catch {
    return false;
  }
}

export const readAllCoursesCache = () =>
  sanitizeCourseCache(readCache("sessionStorage", ALL_COURSES_KEY));

export const writeAllCoursesCache = (courses) => {
  const cleaned = sanitizeCourseCache(courses);
  writeCache("sessionStorage", ALL_COURSES_KEY, cleaned);
  return cleaned;
};

export const clearAllCoursesCache = () =>
  removeCache("sessionStorage", ALL_COURSES_KEY);

export const readLocalCoursesCache = () =>
  sanitizeLocalCourses(readCache("localStorage", LOCAL_COURSES_KEY));

export const upsertLocalCourseCache = (course) => {
  const existing = readLocalCoursesCache();
  if (!course || typeof course !== "object" || !course.code) return existing;
  const cleaned = sanitizeLocalCourses([...existing, course]);
  writeCache("localStorage", LOCAL_COURSES_KEY, cleaned);
  return cleaned;
};

export const clearLegacySessionLocalCoursesCache = () =>
  removeCache("sessionStorage", LOCAL_COURSES_KEY);

export const migrateLegacyLocalCoursesFromSession = () => {
  const legacy = readCache("sessionStorage", LOCAL_COURSES_KEY);
  if (!Array.isArray(legacy) || legacy.length === 0) return [];
  const merged = sanitizeLocalCourses([...readLocalCoursesCache(), ...legacy]);
  if (writeCache("localStorage", LOCAL_COURSES_KEY, merged)) {
    clearLegacySessionLocalCoursesCache();
  }
  return merged;
};
