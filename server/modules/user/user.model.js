import { atomic, operation, person, record } from "../operations/record.js";
import { model, Schema } from "mongoose";
import { addSessions } from "../auth/session.js";
import { getRandomColor } from "../../utils/generate-random-color.js";
import { normalizeCourseCode } from "../../utils/course.js";

const registeredCourse = new Schema(
  {
    code: { type: String, required: true },
    name: { type: String, required: true },
    offeringId: String,
  },
  { _id: false },
);
const previousTerm = new Schema(
  {
    term: {
      type: String,
      required: true,
      match: /^20\d\d\/(Jan-May|July-Nov)$/,
    },
    semester: { type: Number, required: true },
    year: { type: Number, required: true },
    courses: { type: [registeredCourse], required: true, default: undefined },
  },
  { _id: false },
);
const userSchema = Schema({
  inboxRevision: { type: Number, select: false },
  tours: { type: [String], select: false, default: undefined },
  instituteId: { type: String, select: false, unique: true, sparse: true },
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  rollNumber: { type: Number, required: true, unique: true },
  degree: { type: String, required: true },
  courses: { type: [registeredCourse], default: [], required: true },
  readOnly: { type: Array, default: [] },
  previousCourses: { type: [previousTerm], default: [], required: true },
  currentCoursesSyncedAt: Date,
  currentTerm: String,
  currentEdition: String,
  historyTerm: String,
  historyEdition: String,
  refreshCoursesRequested: Boolean,
  previousCoursesSyncedAt: { type: Date },
  department: { type: String, required: true },
  favouriteFileIds: {
    type: [Schema.Types.ObjectId],
    default: undefined,
    select: false,
  },
  favouritesRevision: { type: Number, select: false },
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
      ...user.previousCourses.flatMap((sem) =>
        sem.courses.map((c) => normalizeCourseCode(c.code)),
      ),
    ]);
    user.readOnly = user.readOnly.filter(
      (c) => !courseCodes.has(normalizeCourseCode(c.code)),
    );
  }
});

addSessions(userSchema);

const User = model("User", userSchema);
export default User;

// Keep both lists until their replacements are ready
export function requestCourseRefresh(student, session) {
  return User.updateOne(
    { _id: student._id, rollNumber: student.rollNumber, disabledAt: null },
    {
      $set: { refreshCoursesRequested: true },
      $unset: { previousCoursesSyncedAt: 1, historyTerm: 1 },
    },
    { session },
  );
}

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

export function renameStudent(id, name) {
  return editProfile(id, (user) => {
    const previous = user.name;
    user.name = name;
    return {
      action: "Student renamed",
      fields: { previous, current: user.name },
      people: [user.name],
    };
  });
}

export function AddReadOnlyCourse(userid, code, name) {
  return editProfile(userid, (user) => {
    const normalized = normalizeCourseCode(code);
    const same = (c) => normalizeCourseCode(c.code) === normalized;
    if (
      user.readOnly.some(same) ||
      user.courses.some(same) ||
      user.previousCourses.some((term) => term.courses.some(same))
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
