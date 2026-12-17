export const normalizeCode = (code) => code?.replace(/\s+/g, "").toUpperCase();
export const userCourses = (user) => [
  ...(user.courses || []),
  ...(user.previousCourses || []).flatMap((semester) => semester.courses || []),
  ...(user.readOnly || []),
];
