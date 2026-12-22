import { activity } from "../../utils/activity.js";
import { currentSemester } from "../../config/academic.js";
import { sendInitialCourse } from "../../utils/course-response.js";
import { readCourse } from "../course/browse.js";
import { createHash } from "node:crypto";
import { requireInput } from "../help/input.js";

import {
  renameStudent,
  AddReadOnlyCourse,
  RemoveReadOnly,
} from "./user.model.js";
import { registeredBR } from "../br/registry.js";
import { normalizeCourseCode } from "../../utils/course.js";
import { courseSyncPlan } from "../../utils/course-history.js";

export const getUser = async (req, res) => {
  const user = req.user;
  const semester = currentSemester(user.rollNumber);

  // Only load a course here when opening a direct link
  const refresh = courseSyncPlan(user);
  const requested = req.query.course;
  const code =
    typeof requested === "string" && requested.length <= 64
      ? normalizeCourseCode(requested)
      : "";
  const [isBranchRep, course] = await Promise.all([
    registeredBR(user.email),
    // The browse screen can retry without blocking sign-in
    code ? readCourse(code, user).catch(() => null) : null,
  ]);
  const previousCourses = Array.isArray(user.previousCourses)
    ? user.previousCourses.filter((term) => Array.isArray(term?.courses))
    : [];
  if (previousCourses.length !== user.previousCourses?.length)
    refresh.history = true;
  activity.active(user._id);
  if (course) activity.courseOpened();

  const responseUser = {
    ...(course && { initialCourse: course }),
    sessionTag: createHash("sha256")
      .update(req.cookies.token + ":" + isBranchRep)
      .digest("base64url"),
    _id: user._id,
    tours: user.tours ?? [],
    name: user.name,
    email: user.email,
    rollNumber: user.rollNumber,
    semester,
    degree: user.degree,
    courses: refresh.current ? [] : user.courses,
    department: user.department,
    favouriteFileIds: user.favouriteFileIds ?? [],
    favouritesRevision: user.favouritesRevision ?? 0,
    isBR: isBranchRep,
    readOnly: user.readOnly,
    previousCourses,
    refresh,
  };

  if (course) return sendInitialCourse(req, res, responseUser);
  return res
    .set("Cache-Control", "private, no-store")
    .status(200)
    .json(responseUser);
};

export const updateUserController = async (req, res) => {
  const name = req.body?.newUserData?.newUserName;
  requireInput(typeof name === "string" && name.trim(), "Enter a name.");
  await renameStudent(req.user._id, name.trim());
  return res.sendStatus(204);
};
export const addReadOnly = async (req, res) => {
  const data = req.body;
  if (!data.code || !data.name) return res.sendStatus(400);

  const updatedUser = await AddReadOnlyCourse(
    req.user._id,
    normalizeCourseCode(data.code),
    data.name,
  );
  return res.status(200).json({ readOnly: updatedUser.readOnly });
};

export const deleteReadOnly = async (req, res) => {
  const { code } = req.params;
  if (!code) return res.sendStatus(400);
  const updatedUser = await RemoveReadOnly(
    req.user._id,
    normalizeCourseCode(code),
  );

  return res.status(200).json({ readOnly: updatedUser.readOnly });
};
