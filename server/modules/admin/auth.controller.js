import Admin from "./admin.model.js";
import AppError from "../../utils/app-error.js";
import { adminSessions } from "../auth/session.js";

export const adminLogin = async (req, res, next) => {
  const { userId, password } = req.body;
  if (
    typeof userId !== "string" ||
    typeof password !== "string" ||
    !userId ||
    !password
  )
    return next(new AppError(400, "userId and password required"));

  const admin = await Admin.findOne({ userId });
  if (!admin) return next(new AppError(401, "Invalid credentials"));

  const ok = await admin.comparePassword(password);
  if (!ok) return next(new AppError(401, "Invalid credentials"));

  await adminSessions.issue(admin, res);
  return res.json({ success: true });
};

export const adminLogout = async (req, res) => {
  await adminSessions.end(req, res, Admin);
  return res.json({ success: true });
};

export default { adminLogin, adminLogout };
