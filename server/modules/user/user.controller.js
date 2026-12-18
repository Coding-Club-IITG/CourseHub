import { activity } from "../../utils/activity.js";
import { currentSemester } from "../../config/academic.js";
import { sendInitialCourse } from "../../utils/course-response.js";
import { readCourse } from "../course/browse.js";
import { createHash } from "node:crypto";
import { studentSessions } from "../auth/session.js";
import AppError from "../../utils/app-error.js";
import User from "./user.model.js";
import {
  addToFavourites,
  removeFromFavourites,
  AddReadOnlyCourse,
  RemoveReadOnly,
} from "./user.model.js";
import { updateUserData } from "./user.model.js";
import UserUpdate from "./user-update.model.js";
import { registeredBR } from "../br/registry.js";
import { normalizeCourseCode } from "../../utils/course.js";
import { needsPreviousCourseSync } from "../../utils/course-history.js";

export const getUser = async (req, res, next) => {
  const user = req.user;
  const semester = currentSemester(user.rollNumber);

  // A direct browse link can restore one existing course with the session.
  // Never create a missing course or pay for a tree on ordinary profile checks.
  const needsCourseSync = needsPreviousCourseSync(user);
  const requested = req.query.course;
  const code =
    !needsCourseSync && typeof requested === "string" && requested.length <= 64
      ? normalizeCourseCode(requested)
      : "";
  const [userUpdated, isBranchRep, course] = await Promise.all([
    UserUpdate.exists({ rollNumber: user.rollNumber }),
    registeredBR(user.email),
    // If the optional read fails, leave retries to the normal browse screen.
    code ? readCourse(code, user).catch(() => null) : null,
  ]);
  if (!userUpdated) {
    await studentSessions.end(req, res, User);
    return res
      .status(401)
      .json({ error: "User update required, please log in again" });
  }

  const previousCourses = Array.isArray(user.previousCourses)
    ? user.previousCourses
    : [];
  activity.active(user._id);
  if (course) activity.courseOpened();

  const responseUser = {
    ...(course && { initialCourse: course }),
    sessionTag: createHash("sha256")
      .update(req.cookies.token + ":" + isBranchRep)
      .digest("base64url"),
    _id: user._id,
    name: user.name,
    email: user.email,
    rollNumber: user.rollNumber,
    semester,
    degree: user.degree,
    courses: user.courses,
    department: user.department,
    favourites: user.favourites,
    deviceToken: user.deviceToken,
    isBR: isBranchRep,
    readOnly: user.readOnly,
    previousCourses,
    needsCourseSync,
  };

  if (course) return sendInitialCourse(req, res, responseUser);
  return res
    .set("Cache-Control", "private, no-store")
    .status(200)
    .json(responseUser);
};

export const updateUserController = async (req, res) => {
  const data = req.body;
  await updateUserData(req.user._id, data);
  return res.sendStatus(204);
};
export const addToFavouriteController = async (req, res, next) => {
  const data = req.body;
  if (!data.id || !data.name || !data.path || !data.code)
    return res.sendStatus(400);
  //validate
  const updatedUser = await addToFavourites(
    req.user._id,
    data.name,
    data.id,
    data.path,
    normalizeCourseCode(data.code),
  );
  return res.status(200).json(updatedUser);
};
export const addReadOnly = async (req, res, next) => {
  const data = req.body;
  if (!data.code || !data.name) return res.sendStatus(400);

  const updatedUser = await AddReadOnlyCourse(
    req.user._id,
    normalizeCourseCode(data.code),
    data.name,
  );
  return res.status(200).json(updatedUser);
};

export const deleteReadOnly = async (req, res, next) => {
  const { code } = req.params;
  if (!code) return res.sendStatus(400);
  const updatedUser = await RemoveReadOnly(
    req.user._id,
    normalizeCourseCode(code),
  );

  return res.status(200).json(updatedUser);
};

export const removeFromFavouritesController = async (req, res, next) => {
  const { id } = req.params;
  if (!id) return res.sendStatus(400);
  //validate
  const updatedUser = await removeFromFavourites(req.user._id, id);
  return res.status(200).json(updatedUser);
};
export const updateDeviceToken = async (req, res, next) => {
  const user = req.user;
  const { deviceToken } = req.body;
  if (!deviceToken) return next(new AppError("Invalid device token"));
  await User.findByIdAndUpdate(user._id, { deviceToken: deviceToken });
  return res.json({ status: 200 });
};

export const getFavouritesController = async (req, res, next) => {
  const user = req.user;
  const foundUser = await User.findById(user._id);

  if (!foundUser) {
    return res.status(404).json({ message: "User not found" });
  }

  return res.status(200).json({ favourites: foundUser.favourites });
};
