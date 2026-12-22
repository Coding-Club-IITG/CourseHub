import {
  academicTerm,
  termId,
  activeEdition,
  historyEdition,
} from "../config/academic.js";

export function courseSyncPlan(user, term = academicTerm()) {
  const id = termId(term);
  const requested = Boolean(user.refreshCoursesRequested);
  return {
    current:
      requested ||
      user.currentTerm !== id ||
      user.currentEdition !== activeEdition(term),
    history:
      requested ||
      user.historyTerm !== id ||
      user.historyEdition !== historyEdition(term),
  };
}
