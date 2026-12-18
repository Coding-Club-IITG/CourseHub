import { recordsFor } from "../course/registrations.js";
import {
  registeredCatalogue,
  resolveCourseNames,
} from "../course/registered-catalogue.js";
import { studentSessions } from "./session.js";
import { registrationsFor } from "../../services/registrations.js";
import AppError from "../../utils/app-error.js";

import appConfig from "../../config/default.js";

import { completeLogin } from "./sign-in.js";

import { resolveStudent, studentIdentity } from "./identity.js";

import User from "../user/user.model.js";

import {
  academicTerm,
  currentSemester,
  semesterFor,
} from "../../config/academic.js";

import { normalizeCourseCode } from "../../utils/course.js";

import CourseAllotment from "../course/course-allotment.model.js";
import { courseSyncPlan } from "../../utils/course-history.js";

export const fetchCourses = async (rollNumber) => {
  const started = new Date();
  const academic = academicTerm(started);
  const roll = parseInt(rollNumber);

  // 1. Check local registrations before calling the portal
  const [cached] = await recordsFor([roll], {
    session: academic.session,
    year: academic.currentYear,
  });

  const rawCodes =
    cached?.courses ??
    (await registrationsFor(roll, academic.session, academic.currentYear)).map(
      (row) => row.normalized,
    );
  if (!cached && rawCodes.length === 0)
    throw new AppError(404, "No courses found for this roll number");

  // 2. Resolve course titles and cache new registrations
  const index = await registeredCatalogue(
    rawCodes,
    cached ? undefined : academic.currentYear,
  );
  const courses = resolveCourseNames(rawCodes, index);
  if (!cached)
    await CourseAllotment.updateOne(
      {
        rollNumber: roll,
        session: academic.session,
        year: academic.currentYear,
      },
      { $setOnInsert: { courses: rawCodes } },
      { upsert: true },
    );

  // 3. Update the student's dashboard
  const saved = await User.updateOne(
    { rollNumber },
    {
      $set: {
        courses,
        semester: currentSemester(roll, academic),
        currentCoursesSyncedAt: started,
        refreshCoursesRequested: false,
      },
    },
  );
  if (!saved.matchedCount) throw new AppError(404, "Student unavailable");
  return courses;
};

export const fetchPreviousCourses = async (rollNumber) => {
  const started = new Date();
  const academic = academicTerm(started);
  const roll = parseInt(rollNumber);
  const rollstring = rollNumber.toString();
  const currentYear = parseInt(academic.currentYear);
  const startYear = 2000 + parseInt(rollstring.slice(0, 2));

  const previousCourses = [];
  const configs = [];

  // Queue only the missing terms for a portal lookup
  const cachedSemesters = await recordsFor([roll]);
  const titles = await registeredCatalogue();

  for (let yr = startYear; yr <= currentYear; yr++) {
    if (
      yr > startYear &&
      (yr !== currentYear || academic.session !== "Jan-May")
    ) {
      const cacheHit = cachedSemesters.find(
        (c) => c.session === "Jan-May" && c.year === yr,
      );
      if (cacheHit) {
        const semesterCourses = resolveCourseNames(cacheHit.courses, titles);
        previousCourses.push({
          semester: semesterFor(rollNumber, yr, "Jan-May"),
          year: yr,
          courses: semesterCourses,
        });
      } else {
        configs.push({ sess: "Jan-May", yr });
      }
    }

    if (
      (yr < currentYear ||
        (yr === currentYear && academic.session === "July-Nov")) &&
      (yr !== currentYear || academic.session !== "July-Nov")
    ) {
      const cacheHit = cachedSemesters.find(
        (c) => c.session === "July-Nov" && c.year === yr,
      );
      if (cacheHit) {
        const semesterCourses = resolveCourseNames(cacheHit.courses, titles);
        previousCourses.push({
          semester: semesterFor(rollNumber, yr, "July-Nov"),
          year: yr,
          courses: semesterCourses,
        });
      } else {
        configs.push({ sess: "July-Nov", yr });
      }
    }
  }

  if (configs.length > 0) {
    const responses = await Promise.all(
      configs.map(async ({ sess, yr }) => ({
        sess,
        yr,
        codes: await registrationsFor(roll, sess, yr, true),
      })),
    );
    for (const resObj of responses) {
      const { codes } = resObj;
      if (codes.length > 0) {
        const semesterCourses = resolveCourseNames(
          codes.map((row) => row.normalized),
          titles,
        );
        previousCourses.push({
          semester: semesterFor(rollNumber, resObj.yr, resObj.sess),
          year: resObj.yr,
          courses: semesterCourses,
        });

        const rawCodes = codes.map((c) => normalizeCourseCode(c.normalized));
        await CourseAllotment.updateOne(
          { rollNumber: roll, session: resObj.sess, year: resObj.yr },
          { $setOnInsert: { courses: rawCodes } },
          { upsert: true },
        );
      } else
        throw new AppError(
          503,
          "No confirmed historical record for this period",
        );
    }
  }

  previousCourses.sort((a, b) => a.semester - b.semester);

  const result = await User.updateOne(
    { rollNumber },
    {
      $set: { previousCourses, previousCoursesSyncedAt: started },
    },
  );

  if (!result.matchedCount) throw new AppError(404, "Student unavailable");
  return previousCourses;
};

// BRs also need past registrations to manage older courses
export const fetchCoursesForBr = fetchPreviousCourses;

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
      existingUser = await User.create(userData);
    } catch (error) {
      if (error.code !== 11000) throw error;
      throw new AppError(
        409,
        "Account already registered. Please sign in again.",
      );
    }
  }

  await studentSessions.issue(existingUser, res);
  if (courseSyncPlan(existingUser).needsCourseSync) {
    return res.redirect(`${appConfig.clientURL}/loading`);
  }

  res.redirect(`${appConfig.clientURL}/dashboard`);
};

export const logoutHandler = async (req, res) => {
  await studentSessions.end(req, res, User);
  return res.json({ success: true });
};
