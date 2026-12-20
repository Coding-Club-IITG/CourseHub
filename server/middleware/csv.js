import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import csv from "csv-parser";
import { stagedFile } from "./staging.js";
import AppError from "../utils/app-error.js";

export function csvUpload(handle, options) {
  const receive = stagedFile(10 * 1024 * 1024, options);
  return (req, res) =>
    receive(req, res, async () => {
      const rows = await readRows(createReadStream(req.file.path));
      return handle(req, res, rows);
    });
}
export async function readRows(source) {
  const rows = [];
  try {
    await pipeline(
      source,
      csv({ headers: false, maxRowBytes: 16 * 1024 }),
      async (records) => {
        for await (const record of records) {
          if (rows.length === 10000)
            throw new AppError(413, "Too many CSV rows");
          const row = Object.values(record);
          if (row.some((value) => value.includes("\0")))
            throw new AppError(400, "Invalid CSV data");
          rows.push(row);
        }
      },
    );
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(400, "Could not read CSV");
  }
  if (!rows.length) throw new AppError(400, "Empty CSV");
  return rows;
}
