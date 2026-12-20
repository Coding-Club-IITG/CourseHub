import { registeredBR } from "../modules/br/registry.js";
import { registeredCourses, overlaps } from "../modules/course/entitlement.js";
import { coursesForTarget } from "../modules/course/membership.js";
import { normalizeCourseCode } from "../utils/course.js";

export async function isBR(req, res, next) {
  const [active, courses] = await Promise.all([
    registeredBR(req.user.email),
    registeredCourses([req.user.rollNumber]),
  ]);
  if (!active) return res.status(403).json({ message: "Not authorized as BR" });
  req.managedCourses = courses;
  next();
}

function denied(res) {
  return res.status(403).json({ message: "Course management not permitted" });
}

export function manageCourse(req, res, next) {
  const code = req.body?.course;
  if (
    typeof code !== "string" ||
    !req.managedCourses.has(normalizeCourseCode(code))
  )
    return denied(res);
  next();
}

export function manageTarget(
  select,
  { files = false, withinCourse = false } = {},
) {
  return async (req, res, next) => {
    const id = select(req);
    if (typeof id !== "string" || !/^[a-f0-9]{24}$/i.test(id))
      return res.sendStatus(400);
    const paths = new Set();
    const courses = await coursesForTarget(id, { files, paths });
    if (
      !overlaps(req.managedCourses, courses) ||
      (withinCourse && !courses.has(normalizeCourseCode(req.body.course)))
    )
      return denied(res);
    req.targetCourses = courses;
    req.targetPaths = paths;
    next();
  };
}
