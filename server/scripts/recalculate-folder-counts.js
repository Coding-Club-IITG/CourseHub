// node --env-file=server/.env server/scripts/recalculate-folder-counts.js
// Rebuild file counts from the leaves up and save them to MongoDB

import "dotenv/config";
import { databaseTarget } from "../config/database-target.js";
import mongoose from "mongoose";
import { FolderModel } from "../modules/course/course.model.js";
import { calculateFolderSubtreeCount } from "../utils/folder.js";

async function runRecalculation() {
  try {
    await mongoose.connect(databaseTarget(), {
      serverSelectionTimeoutMS: 5000,
    });

    console.log("Fetching all folders...");
    const allFolders = await FolderModel.find({}).select("_id name childType");
    console.log(`Found ${allFolders.length} folders.`);

    const leafFolders = allFolders.filter((f) => f.childType === "File");
    console.log(`Calculating for ${leafFolders.length} leaf folders...`);
    for (const leaf of leafFolders) {
      await calculateFolderSubtreeCount(leaf._id);
    }

    const branchFolders = allFolders.filter((f) => f.childType === "Folder");
    console.log(`Calculating for ${branchFolders.length} branch folders...`);
    for (const branch of branchFolders) {
      await calculateFolderSubtreeCount(branch._id);
    }

    console.log("Folder file count recalculation completed successfully!");
  } catch {
    console.error(
      "Folder recalculation failed. Check MONGO_URI and folder records.",
    );
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

await runRecalculation();
