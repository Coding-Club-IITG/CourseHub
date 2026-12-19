export const ChangeCurrentCourse = (courseData, courseCode) => {
  return {
    type: "CHANGE_CURRENT_COURSE",
    payload: {
      currentCourse: courseData,
      currentCourseCode: courseCode,
    },
  };
};
export const UpdateCourses = (course) => {
  return {
    type: "UPDATE_COURSES",
    payload: {
      currentCourse: course,
    },
  };
};

export const RemoveYear = (courseCode, yearId) => ({
  type: "REMOVE_YEAR",
  payload: { courseCode, yearId },
});
export const ChangeFolder = (currentFolder) => ({
  type: "CHANGE_CURRENT_FOLDER",
  payload: { currentFolder },
});

export const UpdateFolder = (currentFolder, fromRead = false) => ({
  type: "UPDATE_FOLDER",
  payload: { currentFolder, fromRead },
});

export const ChangeCurrentYearData = (_currYear, _folderStructure) => {
  return {
    type: "CHANGE_CURRENT_YEAR_DATA",
    payload: {
      currentYear: _currYear,
      currentYearFolderStructure: _folderStructure,
    },
  };
};
export const ResetFileBrowserState = () => {
  return {
    type: "RESET_FILE_BROWSER_STATE",
  };
};
export const UpdateFileVerificationStatus = (fileId, status) => ({
  type: "UPDATE_FILE_VERIFICATION_STATUS",
  payload: { fileId, status },
});

export const RemoveFileFromFolder = (fileId) => ({
  type: "REMOVE_FILE_FROM_FOLDER",
  payload: fileId,
});

export const InvalidateCourses = (codes) => ({
  type: "INVALIDATE_COURSES",
  payload: codes,
});
