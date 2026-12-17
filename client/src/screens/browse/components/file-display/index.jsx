import { canViewFile } from "../../../../utils/folder-utils";
import { isReadOnly } from "../../../../utils/user-courses";
import { FileStatus } from "../../../../components/ui/file-status";
import "./styles.scss";
import { useState, useId, useRef } from "react";
import { fileDetails, formatFileSize } from "../../../../utils/format-file";
import { toast } from "../../../../feedback";
import { useDispatch, useSelector } from "react-redux";
import downloadIcon from "@/assets/icons/download-file.svg";
import API_BASE_URL from "../../../../api/server";
import {
  getThumbnail,
  getFileDownloadLink,
  renameFile,
} from "../../../../api/file";
import {
  RemoveFileFromFolder,
  UpdateFileVerificationStatus,
} from "../../../../actions/file-browser-actions.js";
import { FileReviewDialog } from "../../../../components/ui/file-review-dialog";
import { ItemName, ItemButton, DeleteItem } from "../item-name";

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
  const { stem, extension, contributor } = fileDetails(file.name);
  const type = extension.slice(1).toUpperCase();
  const isLoggedIn = useSelector((state) => state.user?.loggedIn);
  const currCourseCode = useSelector(
    (state) => state.fileBrowser?.currentCourseCode,
  );
  const currFolderId = useSelector(
    (state) => state.fileBrowser?.currentFolder?._id,
  );
  const isReadOnlyCourse = isReadOnly(user, currCourseCode);

  const canManage = !isMobileView && user?.isBR && !isReadOnlyCourse;
  const pending = user?.isBR && !file.isVerified;
  const detailsId = useId();
  const download = useRef(null);
  const dispatch = useDispatch();

  if (!canViewFile(file, user?.isBR)) {
    return null;
  }
  const preview_url = file.webUrl;
  const thumbnailUrl =
    typeof file.thumbnail === "string" ? file.thumbnail : file.thumbnail?.url;

  const handleRename = async (name) =>
    (await renameFile(file._id, name)).file.name;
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
    <div className="file-display">
      <div className="file-preview">
        <Thumbnail
          key={thumbnailUrl}
          url={thumbnailUrl}
          fileId={file.fileId}
          type={type}
        />
        <div className="file-tools">
          {canManage && (
            <DeleteItem name={stem} onClick={() => setReview("delete")} />
          )}
          <ItemButton
            ref={download}
            className="download"
            label={`Download ${stem}`}
            title="Download"
            onClick={handleDownload}
          >
            <img src={downloadIcon} alt="" width="18" height="18" />
          </ItemButton>
          {canManage && pending && (
            <ItemButton
              className="verify"
              label={`Verify ${stem}`}
              title="Verify"
              onClick={() => setReview("verify")}
            >
              <span aria-hidden="true" />
            </ItemButton>
          )}
          {pending && <FileStatus pill />}
        </div>
        <button
          type="button"
          className="view"
          onClick={handlePreview}
          aria-label={`View ${stem}`}
          aria-describedby={detailsId}
        >
          <span>View</span>
        </button>
      </div>
      <ItemName
        kind="file"
        id={file._id}
        name={stem}
        title={stem + extension}
        onRename={canManage ? handleRename : undefined}
      />
      <div className="file-details" id={detailsId}>
        <span className="info">
          {type || "File"} · {formatFileSize(file.size)}
        </span>
        <span className="contributor">{contributor}</span>
      </div>
      {review && canManage && (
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
            // The Verify button no longer exists when the dialog closes.
            if (review === "verify")
              requestAnimationFrame(() =>
                download.current?.focus({ preventScroll: true }),
              );
          }}
          onCancel={() => setReview(null)}
        />
      )}
    </div>
  );
};

export default FileDisplay;
