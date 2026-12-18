import { model, Schema } from "mongoose";

const FolderSchema = Schema({
  courses: [{ type: String, required: true }],
  name: { type: String, required: true },
  childType: { type: String, enum: ["File", "Folder"], required: true },
  children: [{ type: Schema.Types.ObjectId, refPath: "childType" }],
  totalFileCount: { type: Number, default: 0 },
});

FolderSchema.index({ children: 1 });
export const FolderModel = model("Folder", FolderSchema);

const FileSchema = Schema({
  contributor: { type: String },
  name: { type: String, required: true },
  fileId: { type: String, required: true },
  size: { type: String, required: true },
  thumbnail: {
    url: { type: String },
    fileId: { type: String },
    path: { type: String },
  },
  webUrl: { type: String, select: false },
  downloadUrl: { type: String, select: false },
  isVerified: { type: Boolean, default: false, required: true },
});

FileSchema.index({ fileId: 1 });
FileSchema.index({ isVerified: 1, _id: -1 });
FileSchema.index({ "thumbnail.fileId": 1 }, { sparse: true });
FileSchema.index({ imagekitFileId: 1 }, { sparse: true });
export const FileModel = model("File", FileSchema);

const CourseSchema = Schema(
  {
    name: { type: String, required: true },
    code: { type: String, required: true, unique: true },
    children: {
      type: [{ type: Schema.Types.ObjectId, ref: "Folder" }],
      default: [],
    },
    books: [{ type: String }],
  },
  { timestamps: true },
);

CourseSchema.index({ children: 1 });
const CourseModel = model("Course", CourseSchema);
export default CourseModel;
