import { fetchCourseList } from "../api/course";
export const LoginUser = ({
  favouriteFileIds,
  favouritesRevision,
  ...user
}) => {
  return {
    type: "LOG_IN",
    payload: {
      user,
      ids: favouriteFileIds,
      revision: favouritesRevision,
    },
  };
};

export const LogoutUser = () => {
  return {
    type: "LOG_OUT",
  };
};
export const AddNewCourseLocal = (course) => {
  return {
    type: "ADD_COURSE_LOCAL",
    payload: {
      course: course,
    },
  };
};
export const UpdateUserAction = (newUserData) => {
  return {
    type: "UPDATE_USER",
    payload: {
      newUserData,
    },
  };
};

export const ClearLocalCourses = () => {
  return {
    type: "CLEAR_LOCAL_COURSES",
  };
};

export const UpdateReadOnlyCourses = (readOnly) => {
  return {
    type: "UPDATE_READONLY_COURSES",
    payload: {
      readOnly,
    },
  };
};

export function refreshCourses(dispatch, user, plan = user.refresh) {
  for (const list of ["current", "history"]) {
    if (!plan?.[list]) continue;
    const update = (status, { courses: rows, hasRegistrationRoster } = {}) =>
      dispatch({
        type: "COURSE_REFRESH",
        payload: {
          sessionTag: user.sessionTag,
          list,
          status,
          rows,
          hasRegistrationRoster,
        },
      });
    if (user.refresh[list] === "failed") update(true);
    fetchCourseList(list).then(
      (data) => update(false, data),
      () => update("failed"),
    );
  }
}
