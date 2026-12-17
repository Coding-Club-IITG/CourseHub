export const normalizeCode = (code) => code?.replace(/\s+/g, "").toUpperCase();
export const userCourses = (user) => [
  ...(user.courses || []),
  ...(user.previousCourses || []).flatMap((semester) => semester.courses || []),
  ...(user.readOnly || []),
];

export function isReadOnly(user, code) {
  const matches = (course) =>
    normalizeCode(course.code) === normalizeCode(code);
  return (
    user?.readOnly?.some(matches) &&
    !user.courses?.some(matches) &&
    !user.previousCourses?.some((semester) => semester.courses?.some(matches))
  );
}
