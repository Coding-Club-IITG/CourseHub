// Older releases persisted course trees and local shortcuts in the browser.
// Clear both stores even on a signed-out visit. New course data lives in Redux.
export function purgeLegacyCourses() {
  for (const name of ["localStorage", "sessionStorage"]) {
    try {
      for (const key of ["LocalCourses", "AllCourses", "profile"])
        globalThis[name].removeItem(key);
    } catch {
      // Storage can be disabled.
    }
  }
}
