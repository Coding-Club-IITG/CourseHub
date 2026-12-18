// node --env-file=server/.env server/scripts/migrate-folders-to-multi-course.js
// Move course into a one-item courses array, replacing any existing array

import mongoose from "mongoose";
import config from "../config/default.js";
import { FolderModel } from "../modules/course/course.model.js";

async function migrate() {
  try {
    console.log("Connecting to DB...");
    await mongoose.connect(config.mongoURI);
    console.log("Connected to DB.");

    console.log("Starting migration of folders...");

    const result = await FolderModel.updateMany(
      { course: { $exists: true } },
      [{ $set: { courses: ["$course"] } }, { $unset: "course" }],
      { updatePipeline: true },
    );

    console.log(
      `Migration completed. Matched ${result.matchedCount} documents and modified ${result.modifiedCount} documents.`,
    );

    process.exit(0);
  } catch (error) {
    console.error("Migration failed:", error);
    process.exit(1);
  }
}

migrate();
