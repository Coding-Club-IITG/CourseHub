import { recordsFor } from "../course/registrations.js";
import { aliasesFor, canonicalCodes } from "../course/alias.js";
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
import CourseModel from "../course/course.model.js";
import {
  getCourseTitle,
  getCourseCodeCaseInsensitiveRegex,
  normalizeCourseCode,
} from "../../utils/course.js";

import UserUpdate from "../user/user-update.model.js";
import CourseAllotment from "../course/course-allotment.model.js";
import logger from "../../utils/logger.js";
import { needsPreviousCourseSync } from "../../utils/course-history.js";

function indexTitles(courses, aliases) {
  const titles = new Map();
  for (const { code, name } of courses) {
    const key = normalizeCourseCode(code);
    if (titles.has(key)) titles.set(key, null);
    else titles.set(key, name);
  }
  return { titles, aliases };
}

function resolveCourseNames(codes, { titles, aliases }) {
  const keys = canonicalCodes(codes, aliases);
  return Array.from(keys, (code) => ({
    code,
    name: getCourseTitle(code, titles.get(code)),
  }));
}

export const fetchCourses = async (rollNumber) => {
  const academic = academicTerm();
  const roll = parseInt(rollNumber);

  // 1. Try to find the cached allotments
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

  const aliases = await aliasesFor(rawCodes);
  const dbCourses = await CourseModel.find({
    code: {
      $in: [...canonicalCodes(rawCodes, aliases)].map(
        getCourseCodeCaseInsensitiveRegex,
      ),
    },
  })
    .select("code name")
    .lean();
  const courses = resolveCourseNames(rawCodes, indexTitles(dbCourses, aliases));
  await User.updateOne({ rollNumber }, { $set: { courses } });
  if (cached) return courses;

  try {
    await CourseAllotment.updateOne(
      {
        rollNumber: roll,
        session: academic.session,
        year: academic.currentYear,
      },
      { $set: { courses: rawCodes } },
      { upsert: true },
    );
  } catch (err) {
    logger.error("Course allotment cache failed", {
      error: err,
      attributes: {
        dependency: "mongodb",
        operation: "cache-course-allotments",
        outcome: "failure",
        retryable: true,
      },
    });
  }

  return courses;
};

export const fetchPreviousCourses = async (rollNumber) => {
  const academic = academicTerm();
  const roll = parseInt(rollNumber);
  const rollstring = rollNumber.toString();
  const currentYear = parseInt(academic.currentYear);
  const startYear = 2000 + parseInt(rollstring.slice(0, 2));

  const previousCourses = [];
  const configs = [];

  // Find all semesters cached for this student to minimize network calls
  const cachedSemesters = await recordsFor([roll]);
  const titles = indexTitles(
    await CourseModel.find({}).select("code name").lean(),
    await aliasesFor(),
  );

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

        // Cache newly fetched historical allotments
        try {
          const rawCodes = codes
            .map((c) => normalizeCourseCode(c.normalized))
            .filter(Boolean);
          await CourseAllotment.updateOne(
            { rollNumber: roll, session: resObj.sess, year: resObj.yr },
            { $set: { courses: rawCodes } },
            { upsert: true },
          );
        } catch (err) {
          logger.error("Previous course cache failed", {
            error: err,
            attributes: {
              dependency: "mongodb",
              operation: "cache-previous-courses",
              outcome: "failure",
              retryable: true,
            },
          });
        }
      }
    }
  }

  previousCourses.sort((a, b) => a.semester - b.semester);

  await User.updateOne(
    { rollNumber },
    {
      $set: { previousCourses, previousCoursesSyncedAt: new Date() },
    },
  );

  return previousCourses;
};

// Keep existing BR refresh callers compatible with the shared course history fetcher.
export const fetchCoursesForBr = fetchPreviousCourses;

export const redirectHandler = async (req, res, next) => {
  let newUser = false;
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
    newUser = true;
  }

  let userUpdated = await UserUpdate.findOne({ rollNumber: roll });

  if (existingUser && !userUpdated) {
    existingUser.semester = currentSemester(roll);
    await existingUser.save();
    const newUpdation = new UserUpdate({ rollNumber: roll });
    await newUpdation.save();
  }

  await studentSessions.issue(existingUser, res);

  if (newUser || (existingUser && !userUpdated)) {
    return res.redirect(`${appConfig.clientURL}/loading`);
  }

  const needsCourseSync = needsPreviousCourseSync(existingUser);

  if (needsCourseSync) {
    return res.redirect(`${appConfig.clientURL}/loading`);
  }

  res.redirect(`${appConfig.clientURL}/dashboard`);
};

export const logoutHandler = async (req, res) => {
  await studentSessions.end(req, res, User);
  return res.json({ success: true });
};
