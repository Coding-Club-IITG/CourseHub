import {
  coursePattern,
  validTitle,
  folderName,
  distinctIds,
  validateChanges,
} from "../../utils/content-fields.js";
import { cleanFileName } from "../../utils/file-name.js";
import { model, Schema } from "mongoose";

const FolderSchema = Schema({
  courses: {
    type: [{ type: String, match: coursePattern, required: true }],
    validate: (v) => v.length > 0 && distinctIds(v),
  },
  name: { type: String, required: true, validate: (v) => folderName(v) === v },
  childType: { type: String, enum: ["File", "Folder"], required: true },
  children: [{ type: Schema.Types.ObjectId, refPath: "childType" }],
  totalFileCount: { type: Number, default: 0 },
});

FolderSchema.path("children").validate(distinctIds);
validateChanges(FolderSchema);
FolderSchema.index({ children: 1 });
export const FolderModel = model("Folder", FolderSchema);

const FileSchema = Schema({
  contributor: { type: String },
  name: {
    type: String,
    required: true,
    validate: (v) => cleanFileName(v) === v,
  },
  fileId: {
    type: String,
    required: true,
    validate: (v) =>
      !!v.trim() && ![".", "..", process.env.ONEDRIVE_FOLDER_ID].includes(v),
  },
  size: {
    type: String,
    required: true,
    validate: (v) => /^[1-9]\d*$/.test(v) && Number.isSafeInteger(Number(v)),
  },
  thumbnail: {
    url: { type: String },
    fileId: { type: String },
    path: { type: String },
  },
  webUrl: { type: String, select: false },
  downloadUrl: { type: String, select: false },
  isVerified: { type: Boolean, default: false, required: true },
});

validateChanges(FileSchema);
FileSchema.index({ fileId: 1 });
FileSchema.index({ isVerified: 1, _id: -1 });
FileSchema.index({ "thumbnail.fileId": 1 }, { sparse: true });
FileSchema.index({ imagekitFileId: 1 }, { sparse: true });
export const FileModel = model("File", FileSchema);

const CourseSchema = Schema(
  {
    name: { type: String, required: true, validate: validTitle },
    code: { type: String, required: true, unique: true, match: coursePattern },
    children: {
      type: [{ type: Schema.Types.ObjectId, ref: "Folder" }],
      default: [],
    },
    books: [{ type: String }],
  },
  { timestamps: true },
);

CourseSchema.path("children").validate(distinctIds);
validateChanges(CourseSchema);
CourseSchema.index({ children: 1 });
const CourseModel = model("Course", CourseSchema);
export default CourseModel;
