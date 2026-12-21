import { atomic, operation, person, record } from "../operations/record.js";
import { model, Schema } from "mongoose";
import { addSessions } from "../auth/session.js";
import { getRandomColor } from "../../utils/generate-random-color.js";
import { normalizeCourseCode } from "../../utils/course.js";

const userSchema = Schema({
  inboxRevision: { type: Number, select: false },
  tours: { type: [String], select: false, default: undefined },
  instituteId: { type: String, select: false, unique: true, sparse: true },
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  rollNumber: { type: Number, required: true, unique: true },
  semester: { type: Number, reqiured: true },
  degree: { type: String, required: true },
  courses: { type: Array, default: [], required: true },
  readOnly: { type: Array, default: [] },
  // Check the BR registry for access because this flag may be stale
  isBR: { type: Boolean, select: false },
  previousCourses: { type: Array, default: [] },
  currentCoursesSyncedAt: Date,
  currentTerm: String,
  currentEdition: String,
  historyTerm: String,
  historyEdition: String,
  refreshCoursesRequested: Boolean,
  previousCoursesSyncedAt: { type: Date },
  department: { type: String, required: true },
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
        (sem.courses ?? [sem]).map((c) => normalizeCourseCode(c.code)),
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

async function editProfile(id, edit) {
  return atomic(async (session) => {
    const user = await User.findById(id).session(session).orFail();
    const actor = person(user);
    const change = edit(user);
    if (!change || !user.isModified()) return user;
    await user.save({ session });
    const { action, fields, people } = change;
    await record(
      session,
      operation(actor, action, actor.name, { affected: actor, people }),
      { fields },
    );
    return user;
  });
}

export function updateUserData(id, { newUserData: data }) {
  return editProfile(id, (user) => {
    if (data.newUserName) {
      const previous = user.name;
      user.name = data.newUserName;
      return {
        action: "Student renamed",
        fields: { previous, current: user.name },
        people: [user.name],
      };
    }
    if (data.newUserSem) {
      const previous = user.semester;
      user.semester = data.newUserSem;
      return {
        action: "Semester changed",
        fields: { previous, current: user.semester },
      };
    }
  });
}

export function addToFavourites(userid, name, id, path, code) {
  return editProfile(userid, (user) => {
    if (user.favourites.some((item) => item.id === id)) return;
    user.favourites.push({ name, id, path, code });
    return { action: "Favourite added" };
  });
}

export function AddReadOnlyCourse(userid, code, name) {
  return editProfile(userid, (user) => {
    const normalized = normalizeCourseCode(code);
    const same = (c) => normalizeCourseCode(c.code) === normalized;
    if (
      user.readOnly.some(same) ||
      user.courses.some(same) ||
      user.previousCourses.some((term) => (term.courses ?? [term]).some(same))
    )
      return;
    user.readOnly.push({ code: normalized, name, color: getRandomColor() });
    return { action: "Shortcut added" };
  });
}

export function RemoveReadOnly(userid, code) {
  return editProfile(userid, (user) => {
    const normalized = normalizeCourseCode(code);
    const next = user.readOnly.filter(
      (c) => normalizeCourseCode(c.code) !== normalized,
    );
    if (next.length === user.readOnly.length) return;
    user.readOnly = next;
    return { action: "Shortcut removed" };
  });
}

export function removeFromFavourites(userid, fileid) {
  return editProfile(userid, (user) => {
    const entry = user.favourites.id(fileid);
    if (!entry) return;
    user.favourites.pull(entry._id);
    return { action: "Favourite removed" };
  });
}
