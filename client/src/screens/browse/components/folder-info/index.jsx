import { buildArchive, safePart } from "../../../../utils/folder-archive";
import { isReadOnly } from "../../../../utils/user-courses";
import "./styles.scss";
import { toast } from "../../../../feedback";
import { useState, useEffect, useRef } from "react";
import { createFolder } from "../../../../api/folder";
import { UpdateFolder } from "../../../../actions/file-browser-actions";
import { useDispatch, useSelector } from "react-redux";
import { AddFolderDialog } from "./add-folder-dialog";
import { saveAs } from "file-saver";
import {
  getSubtreeFileCount,
  findParentFolder,
} from "../../../../utils/folder-utils";
import { useNavigate } from "react-router-dom";

const folderTooLarge = "This folder is too large. Download smaller subfolders.";

const FolderInfo = (props) => {
  const { isBR, name, folderId, courseCode, isMobileView } = props;
  const dispatch = useDispatch();
  const currentFolder = useSelector((state) => state.fileBrowser.currentFolder);
  const totalSubtreeFiles = getSubtreeFileCount(currentFolder, isBR);
  const [showConfirm, setShowConfirm] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [childType, setChildType] = useState("File");
  const [folderError, setFolderError] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const transfer = useRef(null);
  useEffect(() => () => transfer.current?.abort(), [folderId, courseCode]);
  const navigate = useNavigate();

  const currentCourse = useSelector((state) => state.fileBrowser.currentCourse);
  const parent = findParentFolder(currentCourse, folderId);
  const user = useSelector((state) => state.user.user);
  const isReadOnlyCourse = isReadOnly(user, courseCode, currentFolder?.courses);

  const handleCreateFolder = () => {
    setFolderError("");
    setNewFolderName("");
    setChildType("File");
    setShowConfirm(true);
  };

  const handleConfirmCreateFolder = async () => {
    if (isAdding) return;
    setFolderError("");
    setIsAdding(true);
    const folderName = newFolderName.trim();
    if (!folderName?.trim() || !childType) {
      setIsAdding(false);
      return;
    }

    if (
      currentFolder?.children &&
      currentFolder.children.some(
        (item) => item.name.toLowerCase() === folderName.toLowerCase(),
      )
    ) {
      setFolderError(`A file or folder named "${folderName}" already exists.`);
      setIsAdding(false);
      return;
    }

    if (!courseCode || !folderId) {
      setFolderError("No course selected.");
      setIsAdding(false);
      return;
    }

    try {
      const newFolder = await createFolder({
        name: folderName.trim(),
        course: courseCode,
        parentFolder: folderId,
        childType: childType,
      });

      if (currentFolder) {
        dispatch(
          UpdateFolder({
            ...currentFolder,
            children: [...(currentFolder.children || []), newFolder],
          }),
        );
      }
      setShowConfirm(false);
      toast.success(`Folder "${folderName}" created`);
    } catch {
      setFolderError("Couldn't create the folder. Try again.");
    } finally {
      setIsAdding(false);
    }
  };

  const downloadAndSaveFolder = async (folderId, folderName = "folder") => {
    // A second click cancels the current download
    if (transfer.current) {
      transfer.current.abort();
      return;
    }

    if (totalSubtreeFiles === 0) {
      toast.info("No available files to download.");
      return;
    }

    const controller = new AbortController();
    transfer.current = controller;
    try {
      setIsDownloading(true);
      const { blob, saved, failed, tooLarge } = await buildArchive(
        folderId,
        courseCode,
        controller.signal,
      );
      if (tooLarge) {
        toast.info(folderTooLarge);
        return;
      }
      if (!saved) {
        if (failed) toast.error("No files could be downloaded. Try again.");
        else toast.info("Folder is empty. Nothing to download.");
        return;
      }
      saveAs(blob, (safePart(folderName) || "folder") + ".zip");

      if (failed) {
        toast.warning(
          `Incomplete ZIP. Included ${saved} file${saved === 1 ? "" : "s"}, skipped ${failed} item${failed === 1 ? "" : "s"}.`,
        );
      } else {
        toast.success("Download started.");
      }
    } catch (error) {
      if (!controller.signal.aborted)
        toast.error(
          error.response?.status === 413
            ? folderTooLarge
            : "Couldn't prepare the folder. Try again.",
        );
    } finally {
      transfer.current = null;
      setIsDownloading(false);
    }
  };

  if (!folderId && isMobileView) return null;
  return (
    <>
      <FolderHeader
        {...props}
        totalSubtreeFiles={currentFolder ? totalSubtreeFiles : undefined}
        parent={parent}
        isReadOnlyCourse={isReadOnlyCourse}
        isAdding={isAdding}
        isDownloading={isDownloading}
        onAdd={handleCreateFolder}
        onDownload={() => downloadAndSaveFolder(folderId, name)}
        onBack={() => navigate(`/browse/${courseCode}/${parent._id}`)}
      />
      {!isMobileView && showConfirm && (
        <AddFolderDialog
          context={[courseCode, name].filter(Boolean).join(" / ")}
          busy={isAdding}
          error={folderError}
          inputValue={newFolderName}
          onInputChange={(value) => {
            setFolderError("");
            setNewFolderName(value);
          }}
          childType={childType}
          onChildTypeChange={setChildType}
          onConfirm={handleConfirmCreateFolder}
          onCancel={() => setShowConfirm(false)}
        />
      )}
    </>
  );
};

export default FolderInfo;

export function FolderHeader({
  isBR,
  path,
  name,
  canDownload,
  contributionHandler,
  folderId,
  courseCode,
  isMobileView,
  onShare,
  totalSubtreeFiles,
  parent,
  isReadOnlyCourse,
  isAdding,
  isDownloading,
  onBack,
  onAdd,
  onDownload,
}) {
  const empty = totalSubtreeFiles === 0;
  return (
    <div className="folder-info">
      <div className="info">
        {!isMobileView && <p className="path">{path}</p>}
        <div className="curr-folder" key={folderId || name}>
          {parent && (
            <button
              type="button"
              className="folder-back-btn"
              onClick={onBack}
              title={`Back to ${parent.name}`}
              aria-label={`Back to ${parent.name}`}
            >
              <svg
                className="arrow-out"
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M19 12H5" />
                <path d="M12 19l-7-7 7-7" />
              </svg>
              <svg
                className="arrow-in"
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M19 12H5" />
                <path d="M12 19l-7-7 7-7" />
              </svg>
            </button>
          )}

          <p className="folder-name" title={name}>
            {isMobileView && !parent && folderId ? courseCode + " · " : ""}
            {name}
          </p>
          {totalSubtreeFiles !== undefined && (
            <span
              className="folder-header-count-badge"
              title={
                totalSubtreeFiles === null
                  ? "Some subfolders have not loaded yet"
                  : `${totalSubtreeFiles} total files in subtree`
              }
            >
              {totalSubtreeFiles === null
                ? "…"
                : empty
                  ? "EMPTY"
                  : `${totalSubtreeFiles} ${totalSubtreeFiles === 1 ? "FILE" : "FILES"}`}
            </span>
          )}
        </div>
      </div>

      {!isMobileView && (
        <div className="main-actions" data-tour-slot="actions">
          <button
            type="button"
            data-tour="share"
            className="btn"
            onClick={onShare}
          >
            <span className="icon share-icon" />
            Share
          </button>
          {folderId && (
            <>
              <button
                data-tour="zip"
                className="btn download"
                disabled={empty && !isDownloading}
                onClick={onDownload}
                title={
                  isDownloading
                    ? "Cancel folder download"
                    : empty
                      ? "No available files to download"
                      : "Download entire folder as ZIP"
                }
              >
                <span className="icon download-icon"></span>
                <span className="text" aria-live="polite">
                  {isDownloading ? "Cancel" : "Download"}
                </span>
              </button>

              {!isReadOnlyCourse && canDownload && (
                <button
                  data-tour="contribute"
                  className="btn primary"
                  onClick={contributionHandler}
                >
                  <span className="icon plus-icon"></span>
                  <span className="text">
                    {isBR ? "Add File" : "Contribute"}
                  </span>
                </button>
              )}

              {!isReadOnlyCourse && isBR && !canDownload && (
                <AddFolderButton onClick={onAdd} busy={isAdding} />
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
export function AddFolderButton({ onClick, busy }) {
  return (
    <button
      className="btn primary"
      data-tour="add-folder"
      onClick={onClick}
      disabled={busy}
    >
      <span className="icon plus-icon"></span>
      <span className="text">{busy ? "Creating…" : "Add Folder"}</span>
    </button>
  );
}
