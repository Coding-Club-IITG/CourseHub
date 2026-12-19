import {
  academicTerm,
  termId,
  activeEdition,
  historyEdition,
  legacyTerm,
  currentSemester,
} from "../config/academic.js";
export function courseSyncPlan(user, term = academicTerm()) {
  const id = termId(term);
  const current =
    user.currentTerm ??
    (user.currentCoursesSyncedAt
      ? termId(legacyTerm(user.currentCoursesSyncedAt))
      : user.courses?.length &&
          user.semester === currentSemester(user.rollNumber, term)
        ? id
        : null);
  const history =
    user.historyTerm ??
    (user.previousCoursesSyncedAt &&
      termId(legacyTerm(user.previousCoursesSyncedAt)));
  return {
    current:
      Boolean(user.refreshCoursesRequested) ||
      current !== id ||
      (user.currentEdition ?? "legacy") !== activeEdition(term),
    history:
      Boolean(user.refreshCoursesRequested) ||
      history !== id ||
      (user.historyEdition ?? "") !== historyEdition(term),
    needsCourseSync: false,
  };
}
