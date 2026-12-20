import AppError from "../../utils/app-error.js";

export function requireInput(valid, message = "Invalid request") {
  if (!valid) throw new AppError(400, message);
}
export function objectId(value) {
  return typeof value === "string" && /^[a-f0-9]{24}$/.test(value);
}
export function field(value, limit, label) {
  requireInput(
    typeof value === "string" &&
      value.trim() &&
      value.length <= limit &&
      !value.includes("\0"),
    "Enter " + label + " of up to " + limit + " characters.",
  );
  return value.trim();
}
export function retryKey(key) {
  requireInput(typeof key === "string" && /^[a-zA-Z0-9_-]{16,64}$/.test(key));
  return key;
}
export function sameAccount(req, res, next) {
  const id = req.get("X-CourseHub-Account");
  if (id && id !== String(req.user._id))
    throw new AppError(401, "Sign in to continue");
  next();
}
export function privateResponse(req, res, next) {
  res.set("Cache-Control", "private, no-store");
  next();
}
