// node --env-file=server/.env server/scripts/admin-account.js <create|reset> <user-id>
// Enter the password at the hidden prompt or pipe in one line
// Reset signs the admin out of all sessions

import { createInterface } from "node:readline";
import { databaseTarget } from "../config/database-target.js";
import mongoose from "mongoose";
import Admin from "../modules/admin/admin.model.js";

const [action, rawId, ...extra] = process.argv.slice(2);
const userId = rawId?.trim();

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

async function readPassword() {
  const terminal = Boolean(process.stdin.isTTY);
  // Leave out the output stream to hide the password
  const lines = createInterface({
    input: process.stdin,
    terminal,
    historySize: 0,
  });
  if (terminal) process.stderr.write("New password: ");
  try {
    for await (const line of lines) return line;
  } finally {
    lines.close();
    if (terminal) process.stderr.write("\n");
  }
}

async function provision() {
  if (!["create", "reset"].includes(action) || !userId || extra.length) {
    return fail(
      "Usage: node scripts/admin-account.js <create|reset> <user-id>",
    );
  }
  const uri = databaseTarget();
  const password = await readPassword();
  if (!password) return fail("No password entered. Account unchanged.");
  if (Buffer.byteLength(password) > 72) {
    console.error(
      "Warning: bcrypt uses only the first 72 bytes of the password.",
    );
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  await Admin.init();
  if (action === "create") {
    await Admin.create({ userId, password });
  } else {
    const admin = await Admin.findOne({ userId });
    if (!admin) return fail("No administrator found with that user ID.");
    admin.password = password;
    await admin.save();
  }
  console.log("Administrator account updated.");
}

try {
  await provision();
} catch (error) {
  fail(
    error.code === 11000
      ? "That administrator already exists. Use reset to change the password."
      : "Account update failed. Check MONGO_URI and database access.",
  );
} finally {
  await mongoose.disconnect();
}
