const UserReducer = (
  state = {
    loggedIn: false,
    user: {},
    localCourses: [],
  },
  action,
) => {
  switch (action.type) {
    case "TOUR_SEEN": {
      const { section, sessionTag } = action.payload;
      if (!state.loggedIn || sessionTag !== state.user.sessionTag) return state;
      return {
        ...state,
        user: {
          ...state.user,
          tours: [...new Set([...(state.user.tours ?? []), section])],
        },
      };
    }
    case "LOG_IN":
      return {
        ...state,
        loggedIn: true,
        user: { ...state.user, ...action.payload.user },
      };
    case "UPDATE_CURRENT_COURSES":
    case "UPDATE_COURSE_HISTORY": {
      const { sessionTag, previousCourses } = action.payload;
      if (
        !state.loggedIn ||
        !sessionTag ||
        sessionTag !== state.user.sessionTag
      )
        return state;
      const lists =
        action.type === "UPDATE_CURRENT_COURSES"
          ? { courses: action.payload.courses }
          : { previousCourses };
      return {
        ...state,
        user: {
          ...state.user,
          ...lists,
          refresh: {
            ...state.user.refresh,
            [action.type === "UPDATE_CURRENT_COURSES" ? "current" : "history"]:
              false,
          },
        },
      };
    }
    case "UPDATE_READONLY_COURSES":
      return {
        ...state,
        user: {
          ...state.user,
          readOnly: action.payload.readOnly,
        },
      };
    case "LOG_OUT":
      return { ...state, loggedIn: false };
    case "ADD_COURSE_LOCAL": {
      const incomingCode = action.payload.course?.code
        ?.toString()
        ?.replace(/\s+/g, "")
        ?.toLowerCase();
      if (!incomingCode) return state;

      const matchesIncoming = (c) =>
        c?.code?.toString()?.replace(/\s+/g, "")?.toLowerCase() ===
        incomingCode;

      if (state.user?.courses?.some(matchesIncoming)) return state;
      if (
        state.user?.previousCourses
          ?.flatMap((sem) => sem.courses || [])
          .some(matchesIncoming)
      )
        return state;
      if (state.user?.readOnly?.some(matchesIncoming)) return state;
      if (state.localCourses?.some(matchesIncoming)) return state;

      return {
        ...state,
        localCourses: [
          ...state.localCourses,
          {
            code: action.payload.course.code,
            name: action.payload.course.name,
          },
        ],
      };
    }
    case "CLEAR_LOCAL_COURSES":
      return { ...state, localCourses: [] };
    case "UPDATE_USER":
      if (action.payload.newUserData.newUserName) {
        return {
          ...state,
          user: { ...state.user, name: action.payload.newUserData.newUserName },
        };
      }
      return state;
    default:
      return state;
  }
};

export default UserReducer;
