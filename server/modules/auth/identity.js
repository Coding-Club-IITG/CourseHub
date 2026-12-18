import axios from "axios";
import Joi from "joi";
import { instituteTenant } from "../../services/microsoft-oauth.js";
import AppError from "../../utils/app-error.js";
import User from "../user/user.model.js";

const fields =
  "id,userType,displayName,mail,userPrincipalName,surname,department,jobTitle";
const denied = () => new AppError(401, "Use your institute student account.");
const validEmail = Joi.string()
  .email({ tlds: { allow: false } })
  .required();
const text = (value) => (typeof value === "string" ? value.trim() : "");

function department(roll, supplied) {
  const rollmap = {
    "06": "Biosciences and Bioengineering",
    "07": "Chemical Engineering",
    22: "Chemical Science and Technology",
    "04": "Civil Engineering",
    "01": "Computer Science and Engineering",
    50: "Data Science and Artificial Intelligence",
    "02": "Electronics and Communication Engineering",
    "08": "Electronics and Electrical Engineering",
    51: "Energy Engineering",
    21: "Engineering Physics",
    23: "Mathematics and Computing",
    "03": "Mechanical Engineering",
  };

  const mapped = roll.slice(2, 4) === "01" && rollmap[roll.slice(4, 6)];
  return mapped || text(supplied) || "Unknown";
}

export async function studentIdentity(token) {
  let profile;
  try {
    const response = await axios.get(
      "https://graph.microsoft.com/v1.0/me?$select=" + fields,
      {
        headers: { Authorization: "Bearer " + token },
        maxRedirects: 0,
        timeout: 10000,
      },
    );
    profile = response.data;
  } catch {
    throw new AppError(503, "Student profile unavailable. Please try again.");
  }

  const id = text(profile?.id).toLowerCase();
  const roll = text(profile?.surname);
  const email = (
    text(profile?.mail) || text(profile?.userPrincipalName)
  ).toLowerCase();
  if (
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id) ||
    profile?.userType !== "Member" ||
    !/^[1-9]\d{8}$/.test(roll) ||
    validEmail.validate(email).error
  )
    throw denied();
  return {
    instituteId: instituteTenant + "/" + id,
    email,
    roll,
    name: text(profile.displayName) || email.split("@")[0],
    department: department(roll, profile.department),
    degree: text(profile.jobTitle) || "Unknown",
  };
}

// A legacy record may be claimed once, only with both matching email and roll.
// An already bound account can follow a mail change, never a different object.
export async function resolveStudent({ instituteId, email, roll }) {
  const matches = await User.find({
    $or: [{ instituteId }, { rollNumber: Number(roll) }, { email }],
  })
    .collation({ locale: "en", strength: 2 })
    .select("+instituteId")
    .limit(2);
  if (!matches.length) return null;
  const [user] = matches;
  if (
    matches.length !== 1 ||
    user.rollNumber !== Number(roll) ||
    (user.instituteId
      ? user.instituteId !== instituteId
      : user.email.trim().toLowerCase() !== email)
  ) {
    throw denied();
  }
  if (user.instituteId && user.email === email) return user;
  const bound = await User.findOneAndUpdate(
    {
      _id: user._id,
      rollNumber: Number(roll),
      email: user.email,
      instituteId: user.instituteId || { $exists: false },
    },
    {
      $set: {
        instituteId,
        email,
        ...(user.email.toLowerCase() !== email ? { isBR: false } : {}),
      },
    },
    { new: true },
  );
  if (!bound) throw denied();
  return bound;
}
