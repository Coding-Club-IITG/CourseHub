import { studentSessions } from "../modules/auth/session.js";
import User from "../modules/user/user.model.js";
import AppError from "../utils/app-error.js";

const isAuthenticated = async function (req, res, next) {
  const user = await studentSessions.account(req, User);
  if (!user) return next(new AppError(401, "Sign in to continue"));
  req.user = user;
  return next();
};

export default isAuthenticated;
