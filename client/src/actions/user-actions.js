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

export const UpdateCourseHistory = (sessionTag, previousCourses) => ({
  type: "UPDATE_COURSE_HISTORY",
  payload: { sessionTag, previousCourses },
});

export const UpdateCurrentCourses = (sessionTag, courses) => ({
  type: "UPDATE_CURRENT_COURSES",
  payload: { sessionTag, courses },
});
