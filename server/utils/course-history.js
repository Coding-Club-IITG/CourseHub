import { academicTerm, currentSemester } from "../config/academic.js";

export function courseSyncPlan(user, term = academicTerm()) {
  const recent = (stamp) => {
    if (!stamp) return false;
    const saved = academicTerm(stamp);
    return (
      saved.currentYear === term.currentYear && saved.session === term.session
    );
  };
  // Keep old lists until the term changes or someone requests a refresh
  const current =
    user.refreshCoursesRequested === true ||
    (user.currentCoursesSyncedAt
      ? !recent(user.currentCoursesSyncedAt)
      : !user.courses?.length ||
        user.semester !== currentSemester(user.rollNumber, term));
  const history = !recent(user.previousCoursesSyncedAt);
  return {
    current,
    history,
    needsCourseSync: current && !user.courses?.length,
  };
}
