import { beforeId, pageOf, pageSize } from "../../utils/cursor.js";
import { FileModel } from "../course/course.model.js";
import Contribution, { courseCollation } from "./contribution.model.js";

// Resolve files before page boundary
const withFiles = [
  { $sort: { _id: -1 } },
  { $project: { courseCode: 1, updatedAt: 1, parentFolder: 1, files: 1 } },
  {
    $lookup: {
      from: FileModel.collection.name,
      localField: "files",
      foreignField: "_id",
      as: "files",
    },
  },
  {
    $project: {
      courseCode: 1,
      updatedAt: 1,
      parentFolder: 1,
      "files._id": 1,
      "files.name": 1,
      "files.contributor": 1,
      "files.size": 1,
      "files.isVerified": 1,
    },
  },
  { $match: { "files.0": { $exists: true } } },
];

export function personalHistory(user, before) {
  return Contribution.aggregate([
    { $match: { uploadedBy: String(user._id), ...beforeId(before) } },
    ...withFiles,
    { $limit: pageSize + 1 },
  ]);
}

export async function courseSubmissions(courseCode, before) {
  const pending = { files: { $elemMatch: { isVerified: { $ne: true } } } };
  const pipeline = [
    { $match: { courseCode, ...beforeId(before) } },
    ...withFiles,
  ];
  const page = [{ $match: pending }, { $limit: pageSize + 1 }];
  let counts = {};
  let rows;
  if (before) {
    rows = await Contribution.aggregate([...pipeline, ...page]).collation(
      courseCollation,
    );
  } else {
    const [result] = await Contribution.aggregate([
      ...pipeline,
      {
        $facet: {
          page,
          pending: [{ $match: pending }, { $count: "total" }],
          published: [
            { $unwind: "$files" },
            { $match: { "files.isVerified": true } },
            { $count: "total" },
          ],
        },
      },
    ]).collation(courseCollation);
    rows = result.page;
    counts = {
      pending: result.pending[0]?.total ?? 0,
      published: result.published[0]?.total ?? 0,
    };
  }
  const { items, next } = pageOf(rows);
  return { contributions: items, next, ...counts };
}
