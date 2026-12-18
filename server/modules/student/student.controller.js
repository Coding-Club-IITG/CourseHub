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

// A refresh request is independent of the student's session. Keep both
// lists usable until their own replacements have been saved.
const refreshStudentCourses = async (req, res) => {
  const { id } = req.params;
  if (!/^[a-f0-9]{24}$/i.test(id)) return res.sendStatus(400);
  const result = await User.updateOne(
    { _id: id },
    {
      $set: { refreshCoursesRequested: true },
      $unset: { previousCoursesSyncedAt: 1 },
    },
  );
  if (!result.matchedCount) return res.sendStatus(404);
  res.json({ requested: true });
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

export { listStudents, studentCourses, refreshStudentCourses, deleteStudent };
