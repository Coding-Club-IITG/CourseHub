import { fetchCourseList } from "../api/course";
export const LoginUser = (data) => {
  return {
    type: "LOG_IN",
    payload: {
      user: data,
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
    const update = (status, rows) =>
      dispatch({
        type: "COURSE_REFRESH",
        payload: { sessionTag: user.sessionTag, list, status, rows },
      });
    if (user.refresh[list] === "failed") update(true);
    fetchCourseList(list).then(
      (rows) => update(false, rows),
      () => update("failed"),
    );
  }
}
