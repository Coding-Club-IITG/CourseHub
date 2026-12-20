import { atomic, operation, person, record } from "../operations/record.js";
import { studentSessions } from "./session.js";
import AppError from "../../utils/app-error.js";

import appConfig from "../../config/default.js";

import { completeLogin } from "./sign-in.js";

import { resolveStudent, studentIdentity } from "./identity.js";

import User from "../user/user.model.js";

import { currentSemester } from "../../config/academic.js";
export { fetchCourses, fetchPreviousCourses } from "../course/student-lists.js";
export const redirectHandler = async (req, res, next) => {
  const profile = await studentIdentity(await completeLogin(req, res));
  const { roll, email: normalizedEmail } = profile;
  let existingUser = await resolveStudent(profile);

  if (!existingUser) {
    const userData = {
      instituteId: profile.instituteId,
      name: profile.name,
      degree: profile.degree,
      rollNumber: Number(roll),
      email: normalizedEmail,
      semester: currentSemester(roll),
      courses: [],
      department: profile.department,
      previousCourses: [],
      readOnly: [],
    };

    try {
      existingUser = await atomic(async (session) => {
        const [account] = await User.create([userData], { session });
        const actor = person(account);
        await record(
          session,
          operation(actor, "Account created", actor.name, { affected: actor }),
        );
        return account;
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      throw new AppError(
        409,
        "Account already registered. Please sign in again.",
      );
    }
  }

  await studentSessions.issue(existingUser, res);
  res.redirect(`${appConfig.clientURL}/dashboard`);
};

export const logoutHandler = async (req, res) => {
  await studentSessions.end(req, res, User);
  return res.json({ success: true });
};
