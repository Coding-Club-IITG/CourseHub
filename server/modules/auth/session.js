import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import config from "../../config/default.js";
import AppError from "../../utils/app-error.js";

const day = 24 * 60 * 60;
const options = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
};

function sessions(cookie, secret, lifetime) {
  const issuer = "coursehub";
  const audience = cookie;

  function verify(token) {
    if (!token || typeof token !== "string") return null;
    try {
      const claims = jwt.verify(token, secret, {
        issuer,
        audience,
        algorithms: ["HS256"],
        maxAge: lifetime,
      });
      if (
        !/^[a-f0-9]{24}$/.test(claims.sub) ||
        !/^[a-f0-9]{48}$/.test(claims.jti) ||
        !Number.isInteger(claims.exp)
      )
        return null;
      return claims;
    } catch {
      return null;
    }
  }

  return {
    async issue(account, res) {
      const id = randomBytes(24).toString("hex");
      const token = jwt.sign({}, secret, {
        algorithm: "HS256",
        subject: String(account._id),
        jwtid: id,
        expiresIn: lifetime,
        audience,
        issuer,
      });
      const now = new Date();
      const expiresAt = new Date(now.getTime() + lifetime * 1000);
      const filter = { _id: account._id, disabledAt: null };
      // A concurrent password reset must also invalidate a login already in progress.
      if (account.password) filter.password = account.password;

      // Prune expired entries and append atomically. Concurrent logins keep their own sessions.
      const result = await account.constructor.collection.updateOne(filter, [
        {
          $set: {
            sessions: {
              $concatArrays: [
                {
                  $filter: {
                    input: { $ifNull: ["$sessions", []] },
                    as: "s",
                    cond: { $gt: ["$$s.expiresAt", now] },
                  },
                },
                [{ id, expiresAt }],
              ],
            },
          },
        },
      ]);
      if (!result.matchedCount) throw new AppError(401, "Sign-in unavailable");
      res.cookie(cookie, token, { ...options, maxAge: lifetime * 1000 });
    },

    async account(req, model) {
      const claims = verify(req.cookies?.[cookie]);
      if (!claims) return null;
      return model.findOne({
        _id: claims.sub,
        disabledAt: null,
        sessions: {
          $elemMatch: { id: claims.jti, expiresAt: { $gt: new Date() } },
        },
      });
    },

    async end(req, res, model) {
      const claims = verify(req.cookies?.[cookie]);
      if (claims) {
        await model.updateOne(
          { _id: claims.sub },
          { $pull: { sessions: { id: claims.jti } } },
        );
      }
      res.clearCookie(cookie, options);
    },
  };
}

export const studentSessions = sessions("token", config.jwtSecret, 24 * day);
export const adminSessions = sessions("adminToken", config.adminJwtSecret, day);

export function addSessions(schema) {
  schema.add({
    disabledAt: { type: Date, select: false },
    sessions: {
      type: [{ _id: false, id: String, expiresAt: Date }],
      select: false,
      default: undefined,
    },
  });
  schema.pre("save", function () {
    if (this.isModified("disabledAt") || this.isModified("password")) {
      this.sessions = [];
    }
  });
}
