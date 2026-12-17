import "./styles.scss";
import { useState } from "react";
import { fileDetails, formatFileSize } from "../../../../utils/format-file";
import { toast } from "../../../../feedback";
import { useDispatch, useSelector } from "react-redux";
import downloadIcon from "./assets/download.svg";
import API_BASE_URL from "../../../../api/server";
import {
  getThumbnail,
  getFileDownloadLink,
  renameFile,
} from "../../../../api/file";
import {
  ChangeFolder,
  RemoveFileFromFolder,
  UpdateFileVerificationStatus,
} from "../../../../actions/file-browser-actions.js";
import { FileReviewDialog } from "../../../../components/ui/file-review-dialog";
import { ItemActions, RenameDialog } from "../item-actions";

function Thumbnail({ url, fileId, type }) {
  const [replacement, setReplacement] = useState();
  const src = replacement === undefined ? url : replacement;
  const recover = async () => {
    if (replacement !== undefined || !fileId) {
      setReplacement(null);
      return;
    }
    try {
      const next = await getThumbnail(fileId);
      setReplacement(typeof next === "string" && next !== url ? next : null);
    } catch {
      setReplacement(null);
    }
  };
  return (
    <div className="img-preview">
      {src ? (
        <img loading="lazy" alt="" src={src} onError={recover} />
      ) : (
        type || "File"
      )}
    </div>
  );
}
const FileDisplay = ({ file, isMobileView = false }) => {
  const user = useSelector((state) => state.user.user);
  const [review, setReview] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const { stem, extension, contributor } = fileDetails(file.name);
  const type = extension.slice(1).toUpperCase();
  const isLoggedIn = useSelector((state) => state.user?.loggedIn);
  const currCourseCode = useSelector(
    (state) => state.fileBrowser?.currentCourseCode,
  );
  const currFolderId = useSelector(
    (state) => state.fileBrowser?.currentFolder?._id,
  );
  const isReadOnlyCourse =
    user?.readOnly?.some(
      (c) => c.code.toLowerCase() === currCourseCode?.toLowerCase(),
    ) &&
    !user?.courses?.some(
      (c) => c.code.toLowerCase() === currCourseCode?.toLowerCase(),
    ) &&
    !user?.previousCourses?.some((sem) =>
      sem.courses.some(
        (c) => c.code.toLowerCase() === currCourseCode?.toLowerCase(),
      ),
    );

  const currentFolder = useSelector(
    (state) => state.fileBrowser?.currentFolder,
  );
  const [isEditing, setIsEditing] = useState(false);
  const dispatch = useDispatch();

  if (!file.isVerified && !user?.isBR) {
    return null;
  }
  const preview_url = file.webUrl;
  const thumbnailUrl =
    typeof file.thumbnail === "string" ? file.thumbnail : file.thumbnail?.url;

  const handleRename = async (name) => {
    const data = await renameFile(file._id, name);
    dispatch(
      ChangeFolder({
        ...currentFolder,
        children: currentFolder.children.map((child) =>
          child._id === file._id ? { ...child, name: data.file.name } : child,
        ),
      }),
    );
    toast.success("File renamed.");
  };
  const handleDownload = async () => {
    if (!isLoggedIn) {
      toast.error("Please login to download.");
      return;
    }

    try {
      const link = await getFileDownloadLink(file.webUrl);
      const a = document.createElement("a");
      a.href = link;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      toast.error("Couldn’t start the download. Try again.");
    }
  };

  const handlePreview = async () => {
    if (!isLoggedIn) {
      toast.error("Please login to preview file.");
      return;
    }

    const isPdf = file.name.toLowerCase().endsWith(".pdf");
    if (isPdf) {
      window.open(
        `${API_BASE_URL}/api/contribution/view/${file._id}`,
        "_blank",
      );
    } else {
      window.open(preview_url, "_blank");
    }
  };

  return (
    <div className={`file-display ${expanded ? "expanded" : ""}`}>
      <Thumbnail
        key={thumbnailUrl}
        url={thumbnailUrl}
        fileId={file.fileId}
        type={type}
      />
      {user?.isBR && (
        <span
          className={`state-tag ${file.isVerified ? "approved" : "pending"}`}
        >
          {file.isVerified ? "Verified" : "Pending"}
        </span>
      )}
      <button
        type="button"
        className="file-details"
        aria-expanded={expanded}
        title={file.name}
        onClick={() => setExpanded(!expanded)}
      >
        <span className="title">{stem}</span>
        <span className="info">
          {type || "File"} · {formatFileSize(file.size)}
        </span>
        <span className="contributor">{contributor}</span>
      </button>
      <div className="file-tools">
        <button
          type="button"
          className="view"
          onClick={handlePreview}
          aria-label={`View ${stem}`}
        >
          View
        </button>
        <button
          type="button"
          className="download"
          onClick={handleDownload}
          aria-label={`Download ${stem}`}
          title="Download"
        >
          <img src={downloadIcon} alt="" width="18" height="18" />
        </button>
        {!isMobileView && user?.isBR && !isReadOnlyCourse && (
          <ItemActions
            name={stem}
            actions={{
              Verify: !file.isVerified && (() => setReview("verify")),
              Rename: () => setIsEditing(true),
              Delete: () => setReview("delete"),
            }}
          />
        )}
      </div>
      {isEditing && (
        <RenameDialog
          kind="file"
          initialName={stem}
          onSave={handleRename}
          onCancel={() => setIsEditing(false)}
        />
      )}
      {review && (
        <FileReviewDialog
          action={review}
          file={file}
          folderId={currFolderId}
          courseCode={currCourseCode}
          onReviewed={() => {
            dispatch(
              review === "delete"
                ? RemoveFileFromFolder(file._id)
                : UpdateFileVerificationStatus(file._id, true),
            );
            setReview(null);
          }}
          onCancel={() => setReview(null)}
        />
      )}
    </div>
  );
};

export default FileDisplay;
