import AppError from "../../utils/app-error.js";
import CourseModel from "../course/course.model.js";

async function getAdmin(req, res, next) {
  const admin = req.admin;
  if (!admin) return next(new AppError(500, "Something went wrong!"));
  return res.json({
    user: {
      userId: admin.userId,
    },
  });
}

async function getDBCourses(req, res) {
  const dbCourses = await CourseModel.find()
    .select("code name children")
    .lean();
  return res.json(dbCourses);
}

export default { getAdmin, getDBCourses };
