// Clear old course data from both stores, even on signed-out visits
export function purgeLegacyCourses() {
  for (const name of ["localStorage", "sessionStorage"]) {
    try {
      for (const key of ["LocalCourses", "AllCourses", "profile"])
        globalThis[name].removeItem(key);
    } catch {
      // Skip cleanup if storage is blocked
    }
  }
}
