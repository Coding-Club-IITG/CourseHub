import { revokeBR } from "../br/registry.js";
import User from "../user/user.model.js";
import UserUpdate from "../user/user-update.model.js";
import logger from "../../utils/logger.js";
import { directoryPage } from "./directory.js";

const listStudents = async (req, res) => {
  const { rows, ...page } = await directoryPage(
    req.query,
    req.query.isBR === "true",
  );
  res.json({ students: rows, ...page });
};

const studentCourses = async (req, res) => {
  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) return res.sendStatus(400);
  const user = await User.findById(req.params.id).select("courses.code").lean();
  if (!user) return res.sendStatus(404);
  res.json({ courses: user.courses || [] });
};

// PUT /api/student/refresh/:id
// Deletes the student's UserUpdate record so their courses are safely
// re-fetched from the academic portal on their next login.
// (Per issue #144 - directly calling fetchCoursesForBr would block the
// server for 30-40s and only update previousCourses, not current courses.)
const refreshStudentCourses = async (req, res) => {
  try {
    const { id } = req.params;
    const student = await User.findById(id);
    if (!student) return res.status(404).json({ error: "Student not found" });

    await UserUpdate.deleteOne({ rollNumber: student.rollNumber });

    res.status(200).json({
      message:
        "Student update record reset successfully. Courses will be re-fetched on next login.",
    });
  } catch (error) {
    logger.error("Student refresh failed", {
      error,
      attributes: {
        dependency: "mongodb",
        operation: "refresh-student",
        outcome: "failure",
        retryable: false,
      },
    });
    res.status(500).json({ error: "Internal Server Error" });
  }
};

// DELETE /api/student/:id
// Permanently deletes a student document.
const deleteStudent = async (req, res) => {
  try {
    const { id } = req.params;
    if (!/^[a-f0-9]{24}$/i.test(id)) return res.sendStatus(400);
    // Block both existing sessions and concurrent sign-in during cleanup.
    // Leave a disabled record for retry if a dependent write fails.
    const student = await User.findByIdAndUpdate(id, {
      $set: { disabledAt: new Date(), sessions: [] },
    })
      .select("email rollNumber")
      .lean();
    if (!student) return res.status(404).json({ error: "Student not found" });
    await Promise.all([
      revokeBR(student.email),
      UserUpdate.deleteMany({ rollNumber: student.rollNumber }),
    ]);
    await User.deleteOne({ _id: student._id, disabledAt: { $ne: null } });
    res.status(200).json({ message: "Student deleted successfully" });
  } catch (error) {
    logger.error("Student deletion failed", {
      error,
      attributes: {
        dependency: "mongodb",
        operation: "delete-student",
        outcome: "failure",
        retryable: false,
      },
    });
    res.status(500).json({ error: "Internal Server Error" });
  }
};

// POST /api/student/semester-reset
// Deletes all UserUpdate tracking records (forcing re-fetch on next login)
// and atomically clears the courses array on every User document.
const semesterReset = async (req, res) => {
  try {
    // Delete all user update tracking logs so the SSO scraper runs again
    await UserUpdate.deleteMany({});

    // Clear current course associations
    const result = await User.updateMany({}, { $set: { courses: [] } });

    res.status(200).json({
      message:
        "Semester reset successful. All student updates cleared and course lists reset.",
      modifiedCount: result.modifiedCount,
    });
  } catch (error) {
    logger.error("Semester reset failed", {
      error,
      attributes: {
        dependency: "mongodb",
        operation: "semester-reset",
        outcome: "failure",
        retryable: false,
      },
    });
    res.status(500).json({ error: "Internal Server Error" });
  }
};

export {
  listStudents,
  studentCourses,
  refreshStudentCourses,
  deleteStudent,
  semesterReset,
};
