import "./styles.scss";
import { useState } from "react";
import {
  formatFileName,
  formatFileSize,
  formatFileType,
} from "../../../../utils/format-file";
import { toast } from "../../../../feedback";
import { useDispatch, useSelector } from "react-redux";
import capitalise from "../../../../utils/capitalise.js";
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
import FileRename from "./components/file-rename.jsx";
import { fetchFolder } from "../../../../api/folder.js";

const FileDisplay = ({ file, isMobileView = false, index = 0 }) => {
  const user = useSelector((state) => state.user?.user);
  const fileSize = formatFileSize(file.size);
  const fileType = formatFileType(file.name);
  const [review, setReview] = useState(null);

  let name = file.name;
  let _dispName = formatFileName(name);
  let contributor = file.name;
  let untruncatedDispName = name;
  try {
    const lastTildeIndex = name.lastIndexOf("~");
    if (lastTildeIndex !== -1) {
      untruncatedDispName = name.slice(0, lastTildeIndex);
      _dispName = formatFileName(untruncatedDispName);
      let contributorPart = name.slice(lastTildeIndex + 1);
      const dotIdx = contributorPart.indexOf(".");
      contributor =
        dotIdx !== -1 ? contributorPart.slice(0, dotIdx) : contributorPart;
    } else {
      const dotIdx = name.lastIndexOf(".");
      untruncatedDispName = dotIdx !== -1 ? name.slice(0, dotIdx) : name;
      _dispName = formatFileName(untruncatedDispName);
      contributor = "Anonymous";
    }
  } catch {
    _dispName = formatFileName(file.name);
    untruncatedDispName = file.name;
    contributor = "Anonymous";
  }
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

  const handleRename = async (newName) => {
    const trimmed = newName?.trim();
    if (!trimmed || trimmed === untruncatedDispName) return;

    // Validation for illegal OneDrive characters: \ / : * ? " < > |
    const illegalChars = /[\\/:*?"<>|]/;
    if (illegalChars.test(trimmed)) {
      toast.error(
        'Filename cannot contain any of the following characters: \\ / : * ? " < > |',
      );
      return;
    }

    if (trimmed.length > 200) {
      toast.error("Filename is too long (maximum 200 characters).");
      return;
    }

    try {
      const responseData = await renameFile(file._id, trimmed);
      toast.success("File renamed successfully!");
      dispatch(
        ChangeFolder({
          ...currentFolder,
          children: (currentFolder?.children || []).map((child) =>
            child._id === file._id
              ? { ...child, name: responseData.file.name }
              : child,
          ),
        }),
      );
    } catch (err) {
      console.error("Error renaming file:", err);
      toast.error(err.response?.data?.message || "Failed to rename file");
    }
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
    <div
      className={`file-display ${
        user?.isBR ? (file.isVerified ? "verified" : "unverified") : ""
      }`}
      style={{ animationDelay: `${Math.min(index * 30, 150)}ms` }}
    >
      <img
        src={thumbnailUrl}
        style={{ display: "none" }}
        onError={() => {
          async function thumbnailrefresh() {
            await getThumbnail(file.fileId);
            const updatedFolder = await fetchFolder(
              currFolderId,
              currCourseCode,
            );
            dispatch(ChangeFolder(updatedFolder));
          }
          thumbnailrefresh();
        }}
      />
      <div
        className="img-preview"
        style={{
          background: `url(${thumbnailUrl}) center/cover no-repeat`,
        }}
      >
        <div className="top">
          {!isMobileView && user?.isBR && !isReadOnlyCourse && (
            <>
              {!file.isVerified && (
                <button
                  type="button"
                  className="verify"
                  onClick={() => setReview("verify")}
                  title="Verify"
                  aria-label={`Verify ${file.name}`}
                />
              )}
              <button
                type="button"
                className="unverify"
                onClick={() => setReview("delete")}
                title="Delete"
                aria-label={`Delete ${file.name}`}
              />
            </>
          )}

          <span className="download" onClick={handleDownload}></span>
        </div>
        <div className="view" onClick={handlePreview} title={file.name}>
          View
        </div>
      </div>
      <div className="content">
        {isEditing ? (
          <FileRename
            initialName={untruncatedDispName}
            onCancel={() => setIsEditing(false)}
            onSave={(newName) => {
              handleRename(newName);
              setIsEditing(false);
            }}
          />
        ) : (
          <p className="title" title={file.name}>
            {file?.name ? _dispName : "Quiz 1 Answer Key"}
            {!isMobileView && user?.isBR && !isReadOnlyCourse && (
              <span
                className="rename-tick"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsEditing(true);
                }}
                title="Rename"
              ></span>
            )}
          </p>
        )}
        <div className="file-metadata">
          <p className="info">
            {fileType.toUpperCase()} {fileSize}
          </p>
          <p className="contributor">{capitalise(contributor)}</p>
        </div>
      </div>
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
