import { model, Schema } from "mongoose";
import { addSessions } from "../auth/session.js";
import { getRandomColor } from "../../utils/generate-random-color.js";
import { normalizeCourseCode } from "../../utils/course.js";

const userSchema = Schema({
  instituteId: { type: String, select: false, unique: true, sparse: true },
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  rollNumber: { type: Number, required: true, unique: true },
  // branch: { type: String, required: true },
  semester: { type: Number, reqiured: true },
  degree: { type: String, required: true },
  courses: { type: Array, default: [], required: true },
  readOnly: { type: Array, default: [] },
  // Historical records may still contain this flag. The registry is authoritative.
  isBR: { type: Boolean, select: false },
  previousCourses: { type: Array, default: [] },
  previousCoursesSyncedAt: { type: Date },
  department: { type: String, required: true }, //dup
  favourites: [
    {
      name: { type: String },
      id: { type: String },
      path: { type: String },
      code: { type: String },
    },
  ],
  deviceToken: { type: String, default: "" },
});

userSchema.pre("save", function () {
  const user = this;
  if (
    user.isModified("courses") ||
    user.isModified("previousCourses") ||
    user.isModified("readOnly")
  ) {
    const courseCodes = new Set([
      ...user.courses.map((c) => normalizeCourseCode(c.code)),
      ...(user.previousCourses?.flatMap((sem) =>
        sem.courses.map((c) => normalizeCourseCode(c.code)),
      ) || []),
    ]);
    user.readOnly = user.readOnly.filter(
      (c) => !courseCodes.has(normalizeCourseCode(c.code)),
    );
  }
});

addSessions(userSchema);

const User = model("User", userSchema);
export default User;

export const updateUserData = async (userId, userData) => {
  const doc = await User.findById(userId).orFail();
  if (userData.newUserData.newUserName) {
    doc.name = userData.newUserData.newUserName;
  } else if (userData.newUserData.newUserSem) {
    doc.semester = userData.newUserData.newUserSem;
  } else {
    return;
  }
  await doc.save();
};

export const addToFavourites = async (userid, name, id, path, code) => {
  const UserData = await User.findById(userid);
  const favs = UserData.favourites;
  const found = favs.find((item) => item.id === id);
  if (found) return UserData;
  UserData.favourites.push({
    name: name,
    id: id,
    path: path,
    code: code,
  });
  const updatedUser = await UserData.save();
  return updatedUser;
};
export const AddNewCourse = async (userid, code, name) => {
  const UserData = await User.findById(userid);
  const normalizedCode = normalizeCourseCode(code);

  if (
    UserData.courses.some((c) => normalizeCourseCode(c.code) === normalizedCode)
  )
    return UserData;

  const color = getRandomColor();

  // Remove from readOnly if present
  UserData.readOnly = UserData.readOnly.filter(
    (course) => normalizeCourseCode(course.code) !== normalizedCode,
  );

  UserData.courses.push({
    code: normalizedCode,
    name,
    color,
  });
  const updatedUser = await UserData.save();
  return updatedUser;
};

export const AddReadOnlyCourse = async (userid, code, name) => {
  const UserData = await User.findById(userid);
  const normalizedCode = normalizeCourseCode(code);

  if (
    UserData.readOnly.some(
      (c) => normalizeCourseCode(c.code) === normalizedCode,
    )
  )
    return UserData;

  // Check if in courses
  const inCourses = UserData.courses.some(
    (course) => normalizeCourseCode(course.code) === normalizedCode,
  );
  if (inCourses) return UserData;

  // Check if in previousCourses
  const inPrevious = UserData.previousCourses?.some((sem) =>
    sem.courses.some(
      (course) => normalizeCourseCode(course.code) === normalizedCode,
    ),
  );
  if (inPrevious) return UserData;

  const color = getRandomColor();
  UserData.readOnly.push({
    code: normalizedCode,
    name,
    color,
  });
  const updatedUser = await UserData.save();
  return updatedUser;
};

export const RemoveCourse = async (userid, code) => {
  const UserData = await User.findById(userid);
  const normalizedCode = normalizeCourseCode(code);
  let filtered = UserData.courses.filter(
    (course) => normalizeCourseCode(course.code) !== normalizedCode,
  );
  UserData.courses = filtered;
  const updatedUser = await UserData.save();
  return updatedUser;
};

export const RemoveReadOnly = async (userid, code) => {
  const UserData = await User.findById(userid);
  const normalizedCode = normalizeCourseCode(code);
  let filtered = UserData.readOnly.filter(
    (course) => normalizeCourseCode(course.code) !== normalizedCode,
  );
  UserData.readOnly = filtered;
  const updatedUser = await UserData.save();
  return updatedUser;
};

export const removeFromFavourites = async (userid, fileid) => {
  const resp = await User.findOneAndUpdate(
    { _id: userid },
    { $pull: { favourites: { _id: fileid } } },
    { new: true },
  );
  return resp;
};
