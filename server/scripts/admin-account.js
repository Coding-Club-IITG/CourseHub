import { databaseTarget } from "../config/database-target.js";
import mongoose from "mongoose";
import Admin from "../modules/admin/admin.model.js";

// Run on a trusted host with an explicit MONGO_URI. Pipe a single password from
// a secret manager to stdin. Neither the password nor the URI belongs in argv.
const [action, rawId, ...extra] = process.argv.slice(2);
const userId = rawId?.trim();

async function provision() {
  if (
    !["create", "reset"].includes(action) ||
    !userId ||
    extra.length ||
    process.stdin.isTTY
  ) {
    throw new Error();
  }
  const uri = databaseTarget();

  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const part of process.stdin) {
    input += part;
    if (Buffer.byteLength(input) > 74) throw new Error();
  }
  const password = input.replace(/\r?\n$/, "");
  if (
    password.trim().length < 12 ||
    Buffer.byteLength(password) > 72 ||
    /[\r\n\0]/.test(password)
  ) {
    throw new Error();
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  await Admin.init();
  if (action === "create") {
    await Admin.create({ userId, password });
  } else {
    const admin = await Admin.findOne({ userId });
    if (!admin) throw new Error();
    admin.password = password;
    await admin.save();
  }
  console.log("Administrator account updated.");
}

try {
  await provision();
} catch {
  console.error(
    "Account update failed. Check MONGO_URI, create or reset, user ID and the password supplied on stdin (12 or more characters, up to 72 bytes).",
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
