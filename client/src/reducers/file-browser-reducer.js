import { withoutCourses } from "../utils/course-cache";
const replaceFolderInTree = (nodes, targetFolder) => {
  if (!Array.isArray(nodes) || !targetFolder?._id) return nodes;

  let changed = false;
  const nextNodes = nodes.map((node) => {
    if (!node || typeof node !== "object") return node;

    if (node._id === targetFolder._id) {
      changed = true;
      return targetFolder;
    }

    if (Array.isArray(node.children) && node.children.length > 0) {
      const nextChildren = replaceFolderInTree(node.children, targetFolder);
      if (nextChildren !== node.children) {
        changed = true;
        return { ...node, children: nextChildren };
      }
    }

    return node;
  });

  return changed ? nextNodes : nodes;
};

const syncFolderIntoCourseCache = (state, folder, fromRead = false) => {
  if (!folder?._id || !state.currentCourseCode) {
    return {
      allCourseData: state.allCourseData,
      currentCourse: state.currentCourse,
      currentYearFolderStructure: state.currentYearFolderStructure,
    };
  }

  // Populated children can differ by course. Keep the edited tree and
  // discard other views of that folder until they are opened again.
  const others = fromRead
    ? []
    : (folder.courses ?? []).filter(
        (code) => code.toUpperCase() !== state.currentCourseCode.toUpperCase(),
      );
  const retained = withoutCourses(state.allCourseData, others);
  const nextAllCourseData = Array.isArray(retained)
    ? retained.map((course) => {
        if (
          !course?.code ||
          course.code.toLowerCase() !== state.currentCourseCode.toLowerCase()
        ) {
          return course;
        }
        const nextChildren = replaceFolderInTree(course.children || [], folder);
        if (nextChildren === course.children) return course;
        return { ...course, children: nextChildren };
      })
    : state.allCourseData;

  const nextCurrentCourse = Array.isArray(state.currentCourse)
    ? replaceFolderInTree(state.currentCourse, folder)
    : state.currentCourse;

  let nextCurrentYearFolderStructure = state.currentYearFolderStructure;

  const activeYearFolder =
    Array.isArray(nextCurrentCourse) &&
    state.currentYear !== null &&
    state.currentYear !== undefined
      ? nextCurrentCourse[state.currentYear]
      : null;

  if (activeYearFolder?._id === folder._id) {
    nextCurrentYearFolderStructure = Array.isArray(folder.children)
      ? folder.children
      : [];
  } else if (Array.isArray(state.currentYearFolderStructure)) {
    nextCurrentYearFolderStructure = replaceFolderInTree(
      state.currentYearFolderStructure,
      folder,
    );
  }

  return {
    allCourseData: nextAllCourseData,
    currentCourse: nextCurrentCourse,
    currentYearFolderStructure: nextCurrentYearFolderStructure,
  };
};

const FileBrowserReducer = (
  state = {
    currentCourse: null,
    currentCourseCode: null,
    currentFolder: null,
    currentYear: null,
    currentYearFolderStructure: [],
    allCourseData: [],
  },
  action,
) => {
  switch (action.type) {
    case "CHANGE_CURRENT_COURSE":
      return {
        ...state,
        currentCourse: action.payload.currentCourse,
        currentCourseCode: action.payload.currentCourseCode,
      };
    case "INVALIDATE_COURSES": {
      const allCourseData = withoutCourses(state.allCourseData, action.payload);
      return allCourseData === state.allCourseData
        ? state
        : { ...state, allCourseData };
    }
    case "UPDATE_COURSES": {
      const course = action.payload.currentCourse;
      if (!course?.code || !Array.isArray(course.children)) return state;
      return {
        ...state,
        allCourseData: [
          ...withoutCourses(state.allCourseData, [course.code]),
          course,
        ],
      };
    }

    case "REMOVE_YEAR": {
      const { courseCode, yearId } = action.payload;
      const matches = (code) =>
        code?.toUpperCase() === courseCode.toUpperCase();
      const withoutYear = (years) =>
        years.filter((year) => year._id !== yearId);
      const allCourseData = state.allCourseData.map((course) =>
        matches(course.code)
          ? { ...course, children: withoutYear(course.children) }
          : course,
      );
      if (!matches(state.currentCourseCode) || !state.currentCourse)
        return { ...state, allCourseData };
      const currentCourse = withoutYear(state.currentCourse);
      const active = state.currentCourse[state.currentYear];
      const removed = active?._id === yearId;
      const currentYear = removed
        ? currentCourse.length
          ? Math.min(state.currentYear, currentCourse.length - 1)
          : null
        : currentCourse.indexOf(active);
      const year = currentCourse[currentYear];
      return {
        ...state,
        allCourseData,
        currentCourse,
        currentYear,
        currentYearFolderStructure: year?.children || [],
        currentFolder: removed ? year || null : state.currentFolder,
      };
    }
    case "CHANGE_CURRENT_FOLDER":
      return { ...state, currentFolder: action.payload.currentFolder };
    case "UPDATE_FOLDER":
      if (!action.payload.currentFolder) {
        return { ...state, currentFolder: null };
      }

      const { currentFolder, fromRead } = action.payload;
      if (!fromRead && currentFolder._id !== state.currentFolder?._id) {
        return {
          ...state,
          allCourseData: withoutCourses(
            state.allCourseData,
            currentFolder.courses ?? [],
          ),
        };
      }
      const syncedState = syncFolderIntoCourseCache(
        state,
        currentFolder,
        fromRead,
      );

      return {
        ...state,
        currentFolder: action.payload.currentFolder,
        allCourseData: syncedState.allCourseData,
        currentCourse: syncedState.currentCourse,
        currentYearFolderStructure: syncedState.currentYearFolderStructure,
      };
    case "CHANGE_CURRENT_YEAR_DATA":
      return {
        ...state,
        currentYear: action.payload.currentYear,
        currentYearFolderStructure: [
          ...action.payload.currentYearFolderStructure,
        ],
      };
    case "RESET_FILE_BROWSER_STATE":
      return {
        ...state,
        currentCourse: null,
        currentCourseCode: null,
        currentFolder: null,
        currentYear: null,
      };
    case "UPDATE_FILE_VERIFICATION_STATUS":
      if (
        !state.currentFolder?.children?.some(
          (file) => file._id === action.payload.fileId,
        )
      )
        return state;
      const verifiedFolder = {
        ...state.currentFolder,
        children: state.currentFolder.children.map((file) =>
          file._id === action.payload.fileId
            ? { ...file, isVerified: action.payload.status }
            : file,
        ),
      };
      const verifiedSyncedState = syncFolderIntoCourseCache(
        state,
        verifiedFolder,
      );

      return {
        ...state,
        currentFolder: verifiedFolder,
        allCourseData: verifiedSyncedState.allCourseData,
        currentCourse: verifiedSyncedState.currentCourse,
        currentYearFolderStructure:
          verifiedSyncedState.currentYearFolderStructure,
      };
    case "REMOVE_FILE_FROM_FOLDER":
      if (
        !state.currentFolder?.children?.some(
          (file) => file._id === action.payload,
        )
      )
        return state;
      const folderAfterFileRemoval = {
        ...state.currentFolder,
        children: state.currentFolder.children.filter(
          (file) => file._id !== action.payload,
        ),
      };
      const fileRemovedSyncedState = syncFolderIntoCourseCache(
        state,
        folderAfterFileRemoval,
      );

      return {
        ...state,
        currentFolder: folderAfterFileRemoval,
        allCourseData: fileRemovedSyncedState.allCourseData,
        currentCourse: fileRemovedSyncedState.currentCourse,
        currentYearFolderStructure:
          fileRemovedSyncedState.currentYearFolderStructure,
      };

    default:
      return state;
  }
};

export default FileBrowserReducer;
