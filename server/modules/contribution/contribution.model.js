import { model, Schema } from "mongoose";

const ContributionSchema = Schema(
  {
    contributionId: { type: String, index: true },
    remaining: { type: Number, select: false },
    uploadedBy: { type: String },
    courseCode: { type: String },
    parentFolder: { type: Schema.Types.ObjectId, ref: "Folder" },
    files: [{ type: Schema.Types.ObjectId, ref: "File" }],
    // Older batches may have this flag. Only each file determines publication.
    approved: { type: Boolean, select: false },
    description: { type: String },
  },
  { timestamps: true },
);

ContributionSchema.index({ files: 1 });
const Contribution = model("Contribution", ContributionSchema);

export default Contribution;
