import dotenv from "dotenv";
import mongoose from "mongoose";
import path from "path";
import { fileURLToPath } from "url";
import { databaseTarget } from "../config/database-target.js";
import EventModel, { EXAM_DATES_ID } from "../modules/event/event.model.js";
import BR from "../modules/br/br.model.js";
import { emailCollation, normalizeEmail } from "../modules/br/registry.js";
import { validEmail } from "../utils/email.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const addDaysAtUtcMidnight = (baseDate, daysToAdd) => {
  const date = new Date(
    Date.UTC(
      baseDate.getUTCFullYear(),
      baseDate.getUTCMonth(),
      baseDate.getUTCDate(),
    ),
  );
  date.setUTCDate(date.getUTCDate() + daysToAdd);
  return date;
};

const buildExamDateSeed = (today = new Date()) => {
  return {
    _id: EXAM_DATES_ID,
    firstYearDates: {
      midSem: addDaysAtUtcMidnight(today, 45),
      endSem: addDaysAtUtcMidnight(today, 110),
    },
    otherDates: {
      midSem: addDaysAtUtcMidnight(today, 42),
      endSem: addDaysAtUtcMidnight(today, 105),
    },
  };
};

async function seed() {
  try {
    const uri = databaseTarget();
    const email = normalizeEmail(process.env.EMAIL_ID);
    if (validEmail.validate(email).error) throw new Error("Invalid BR email");

    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    // Leave both current and legacy exam schedules to the administrator.
    if (!(await EventModel.exists({}))) {
      await EventModel.updateOne(
        { _id: EXAM_DATES_ID },
        { $setOnInsert: buildExamDateSeed() },
        { upsert: true },
      );
    }
    await BR.updateOne(
      { email },
      { $setOnInsert: { email } },
      { upsert: true, collation: emailCollation },
    );
    console.log("Seed complete. Existing records have been preserved.");
  } catch {
    console.error("Seed failed. Check MONGO_URI and EMAIL_ID.");
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

await seed();
