import { model, Schema } from "mongoose";
import {
  authorize,
  challenge,
  exchange,
} from "../../services/microsoft-oauth.js";
import AppError from "../../utils/app-error.js";

const LoginAttempt = model(
  "LoginAttempt",
  new Schema({
    _id: String,
    expiresAt: { type: Date, expires: 0, required: true },
  }),
);
const lifetime = 10 * 60 * 1000;
const options = { scope: "User.Read", redirectUri: process.env.REDIRECT_URI };
const cookie = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/api/auth/login/redirect",
};
const cookieName = (state) => "signIn_" + state;
const valid = (value) =>
  typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
const invalid = () =>
  new AppError(400, "Sign-in expired or invalid. Please start again.");

export async function loginHandler(_req, res) {
  const { url, state, verifier } = authorize(options);
  await LoginAttempt.create({
    _id: challenge(state + verifier),
    expiresAt: new Date(Date.now() + lifetime),
  });
  res.cookie(cookieName(state), verifier, { ...cookie, maxAge: lifetime });
  res.set("Cache-Control", "no-store").redirect(url);
}

export async function completeLogin(req, res) {
  res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  const { state, code } = req.query;
  if (!valid(state)) throw invalid();
  const key = cookieName(state);
  const verifier = req.cookies?.[key];
  if (!valid(verifier)) throw invalid();
  res.clearCookie(key, cookie);
  // Consume once across workers. Expiry is checked even before TTL cleanup.
  const result = await LoginAttempt.deleteOne({
    _id: challenge(state + verifier),
    expiresAt: { $gt: new Date() },
  });
  if (
    !result.deletedCount ||
    req.query.error !== undefined ||
    typeof code !== "string" ||
    !code ||
    code.length > 8192
  )
    throw invalid();
  const tokens = await exchange(options, code, verifier);
  return tokens.access_token;
}
