export const normalizeCode = (code) => code?.replace(/\s+/g, "").toUpperCase();
export const courseListsReady = ({ refresh }) =>
  !refresh?.current && !refresh?.history;
export const userCourses = (user) => [
  ...(user.courses || []),
  ...(user.previousCourses || []).flatMap((semester) => semester.courses || []),
  ...(user.readOnly || []),
];

export function courseOptions(user) {
  const unique = new Map();
  const add = (courses, group) => {
    for (const course of courses || []) {
      const code = normalizeCode(course.code);
      if (code && !unique.has(code))
        unique.set(code, { code, name: course.name || "", group });
    }
  };
  add(user.courses, "Current");
  for (const semester of user.previousCourses || [])
    add(semester.courses, "Previous");
  add(user.readOnly, "Read-only");
  return [...unique.values()];
}

export function matchCourses(options, query) {
  const term = normalizeCode(query);
  if (!term) return options;
  const words = query.trim().toUpperCase().split(/\s+/);
  const ranked = [[], [], [], []];
  for (const course of options) {
    const { code } = course;
    const name = course.name.toUpperCase();
    if (code === term) ranked[0].push(course);
    else if (code.startsWith(term)) ranked[1].push(course);
    else if (normalizeCode(name).startsWith(term)) ranked[2].push(course);
    else if (
      code.includes(term) ||
      words.every((word) =>
        [code, ...name.split(/\s+/)].some((part) =>
          word.length < 3 ? part.startsWith(word) : part.includes(word),
        ),
      )
    )
      ranked[3].push(course);
  }
  return ranked.flat();
}

export function isReadOnly(user, code) {
  const matches = (course) =>
    normalizeCode(course.code) === normalizeCode(code);
  return (
    user?.readOnly?.some(matches) &&
    !user.courses?.some(matches) &&
    !user.previousCourses?.some((semester) => semester.courses?.some(matches))
  );
}
