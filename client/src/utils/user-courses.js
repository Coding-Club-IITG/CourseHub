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

// Redux replaces the profile when either list changes. Share one lookup
// across every file and folder rendered for that profile.
const registrations = new WeakMap();
function registered(user) {
  if (!registrations.has(user)) {
    const codes = new Set();
    if (!user.refresh?.current)
      for (const course of user.courses ?? [])
        codes.add(normalizeCode(course.code));
    if (!user.refresh?.history)
      for (const term of user.previousCourses ?? [])
        for (const course of term.courses ?? [term])
          codes.add(normalizeCode(course.code));
    registrations.set(user, codes);
  }
  return registrations.get(user);
}

export function isReadOnly(user, code, linked) {
  if (!user || !code) return true;
  const codes = registered(user);
  if (linked?.length)
    return !linked.some((value) => codes.has(normalizeCode(value)));
  return !codes.has(normalizeCode(code));
}

export function withoutDuplicateShortcuts(user) {
  if (!user.readOnly?.length) return user;
  const seen = new Set(registered(user));
  const readOnly = user.readOnly.filter((course) => {
    const code = normalizeCode(course.code);
    if (!code || seen.has(code)) return false;
    seen.add(code);
    return true;
  });
  return { ...user, readOnly };
}
