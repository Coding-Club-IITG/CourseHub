// EMAIL_ID=br@example.edu npm --prefix server run seed:app
// Set the initial BR email here or in server/.env
// Set real exam dates in Semester after sign-in

import dotenv from "dotenv";
import mongoose from "mongoose";
import path from "path";
import { fileURLToPath } from "url";
import { databaseTarget } from "../config/database-target.js";

import { enroll, normalizeEmail } from "../modules/br/registry.js";
import { validEmail } from "../utils/email.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });

async function seed() {
  try {
    const uri = databaseTarget();
    const email = normalizeEmail(process.env.EMAIL_ID);
    if (validEmail.validate(email).error) throw new Error("Invalid BR email");

    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    await enroll(email);
    console.log("Seed complete. Existing records have been preserved.");
  } catch {
    console.error("Seed failed. Check MONGO_URI and EMAIL_ID.");
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

await seed();
