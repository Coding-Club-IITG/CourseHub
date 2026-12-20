import { studentSessions } from "../modules/auth/session.js";
import User from "../modules/user/user.model.js";
import AppError from "../utils/app-error.js";

export const authenticate = (fields) => async (req, res, next) => {
  const user = await studentSessions.account(req, User, fields);
  if (!user) return next(new AppError(401, "Sign in to continue"));
  req.user = user;
  return next();
};

export default authenticate();
