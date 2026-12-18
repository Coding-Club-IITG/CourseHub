import Admin from "../modules/admin/admin.model.js";
import { adminSessions } from "../modules/auth/session.js";
import AppError from "../utils/app-error.js";

async function isAdmin(req, res, next) {
  const admin = await adminSessions.account(req, Admin);
  if (!admin) return next(new AppError(403, "Not Authorized!"));
  req.admin = admin;
  return next();
}

export default isAdmin;
