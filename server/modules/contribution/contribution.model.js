import {
  coursePattern,
  distinctIds,
  validateChanges,
} from "../../utils/content-fields.js";
import { model, Schema } from "mongoose";

const ContributionSchema = Schema(
  {
    contributionId: {
      type: String,
      index: true,
      required: true,
      match: /^[a-f0-9-]{36}$/,
    },
    // Only drafts started after Operations launched carry an expected count
    draftExpires: { type: Date, select: false, expires: 0 },
    expectedFiles: { type: Number, select: false },
    firstAttachment: { type: Date, select: false },
    remaining: {
      type: Number,
      select: false,
      required: true,
      min: 0,
      max: 40,
      validate: Number.isInteger,
    },
    uploadedBy: { type: String, required: true, match: /^[a-f0-9]{24}$/ },
    courseCode: { type: String, required: true, match: coursePattern },
    parentFolder: {
      type: Schema.Types.ObjectId,
      ref: "Folder",
      required: true,
    },
    files: [{ type: Schema.Types.ObjectId, ref: "File" }],
    // Older batches have this flag but approval now belongs to each file
    approved: { type: Boolean, select: false },
    description: { type: String, trim: true, required: true, maxlength: 1000 },
  },
  { timestamps: true },
);

ContributionSchema.path("files").validate(
  (ids) => distinctIds(ids) && ids.length <= 40,
);
validateChanges(ContributionSchema);
ContributionSchema.index({ files: 1 });
ContributionSchema.index({ uploadedBy: 1, _id: -1 });
export const courseCollation = { locale: "en", strength: 2 };
ContributionSchema.index(
  { courseCode: 1, _id: -1 },
  { collation: courseCollation },
);
const Contribution = model("Contribution", ContributionSchema);

export default Contribution;
