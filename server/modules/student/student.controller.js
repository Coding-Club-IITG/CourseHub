import { currentCodes } from "../course/registrations.js";
import { deleteInbox } from "../help/models.js";
import { atomic, operation, person, record } from "../operations/record.js";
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
  const user = await User.findById(req.params.id).select("rollNumber").lean();
  if (!user) return res.sendStatus(404);
  res.json({ courses: await currentCodes(user.rollNumber) });
};

// Keep each course list until its replacement is ready
const refreshStudentCourses = async (req, res) => {
  const { id } = req.params;
  if (!/^[a-f0-9]{24}$/i.test(id)) return res.sendStatus(400);
  const found = await atomic(async (session) => {
    const student = await User.findById(id)
      .select("name rollNumber")
      .session(session)
      .lean();
    if (!student) return false;
    const result = await User.updateOne(
      { _id: id },
      {
        $set: { refreshCoursesRequested: true },
        $unset: { previousCoursesSyncedAt: 1, historyTerm: 1 },
      },
      { session },
    );
    if (result.modifiedCount)
      await record(
        session,
        operation(person(req.admin), "Course refresh requested", student.name, {
          affected: person(student),
        }),
      );
    return result.matchedCount;
  });
  if (!found) return res.sendStatus(404);
  res.json({ requested: true });
};

const deleteStudent = async (req, res) => {
  try {
    const { id } = req.params;
    if (!/^[a-f0-9]{24}$/i.test(id)) return res.sendStatus(400);
    // Disable sign-in first so a failed cleanup can be retried safely
    const op = await atomic(async (session) => {
      const student = await User.findById(id)
        .select("email name rollNumber +disabledAt")
        .session(session)
        .lean();
      if (!student) return;
      const group = operation(
        person(req.admin),
        "Student deletion",
        student.name,
        { affected: person(student), batch: true },
      );
      if (!student.disabledAt) {
        const result = await User.updateOne(
          { _id: id, disabledAt: null },
          { $set: { disabledAt: new Date(), sessions: [] } },
          { session },
        );
        if (!result.modifiedCount) throw new Error("Student changed");
        await record(session, group, { fields: { access: "Revoked" } });
      }
      return group;
    });
    if (!op) return res.status(404).json({ error: "Student not found" });
    await deleteInbox(id);
    await atomic(async (session) => {
      const student = await User.findOne({ _id: id, disabledAt: { $ne: null } })
        .select("email rollNumber")
        .session(session)
        .lean();
      if (!student) return;
      const revoked = await revokeBR(student.email, session);
      await UserUpdate.deleteMany(
        { rollNumber: student.rollNumber },
        { session },
      );
      const gone = await User.deleteOne(
        { _id: student._id, disabledAt: { $ne: null } },
        { session },
      );
      if (!gone.deletedCount) throw new Error("Student changed");
      await record(
        session,
        { ...op, batch: false },
        {
          fields: {
            profile: "Deleted",
            ...(revoked.deletedCount && { br: "Revoked" }),
          },
        },
      );
    });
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
