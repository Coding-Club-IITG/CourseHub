import { academicTerm, currentSemester } from "../config/academic.js";

export function courseSyncPlan(user, term = academicTerm()) {
  const recent = (stamp) => {
    if (!stamp) return false;
    const saved = academicTerm(stamp);
    return (
      saved.currentYear === term.currentYear && saved.session === term.session
    );
  };
  // Legacy lists remain usable until the next term or an explicit refresh.
  // An old personal list is never a source of management rights.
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
