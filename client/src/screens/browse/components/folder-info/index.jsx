import { visibleFilename } from "../../../../utils/format-file";
import { isReadOnly } from "../../../../utils/user-courses";
import "./styles.scss";
import { toast } from "../../../../feedback";
import { useState } from "react";
import { createFolder } from "../../../../api/folder";
import { UpdateFolder } from "../../../../actions/file-browser-actions";
import { useDispatch, useSelector } from "react-redux";
import { AddFolderDialog } from "./add-folder-dialog";
import { fileUrl } from "../../../../api/file";
import { saveAs } from "file-saver";
import { fetchFolder } from "../../../../api/folder";
import {
  getSubtreeFileCount,
  findParentFolder,
} from "../../../../utils/folder-utils";
import { useNavigate } from "react-router-dom";

async function buildArchive(folderId, courseCode) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  let saved = 0;
  let failed = 0;
  async function addFolder(id, path) {
    const folder = await fetchFolder(id, courseCode);
    if (!Array.isArray(folder?.children)) throw new Error("Invalid folder");
    for (const child of folder.children) {
      try {
        const name =
          folder.childType === "Folder" ? child.name : visibleFilename(child);
        if (!name || /^[. ]+$|[\\/:*?"<>|\x00-\x1f]/.test(name))
          throw new Error("Invalid path");
        const entry = path + name;
        if (folder.childType === "Folder") {
          await addFolder(child._id, entry + "/");
        } else {
          if (child.isVerified !== true) continue;
          if (zip.file(entry)) throw new Error("Duplicate file path");
          const response = await fetch(fileUrl(child._id, "archive"), {
            credentials: "include",
          });
          if (!response.ok) throw new Error("Failed to fetch file");
          zip.file(entry, await response.blob());
          saved++;
        }
      } catch {
        failed++;
      }
    }
  }
  await addFolder(folderId, "");
  return { zip, saved, failed };
}

const FolderInfo = ({
  isBR,
  path,
  name,
  canDownload,
  contributionHandler,
  folderId,
  courseCode,
  isMobileView = false,
  onShare,
}) => {
  const dispatch = useDispatch();
  const currentFolder = useSelector((state) => state.fileBrowser.currentFolder);
  const totalSubtreeFiles = getSubtreeFileCount(currentFolder, isBR);
  const [showConfirm, setShowConfirm] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [childType, setChildType] = useState("File");
  const [folderError, setFolderError] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const navigate = useNavigate();

  const currentCourse = useSelector((state) => state.fileBrowser.currentCourse);
  const parent = findParentFolder(currentCourse, folderId);
  const user = useSelector((state) => state.user.user);
  const isReadOnlyCourse = isReadOnly(user, courseCode);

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
      setFolderError("Couldn’t create the folder. Try again.");
    } finally {
      setIsAdding(false);
    }
  };

  const downloadAndSaveFolder = async (folderId, folderName = "folder") => {
    if (isDownloading) return;

    if (totalSubtreeFiles === 0) {
      toast.info("No available files to download.");
      return;
    }

    try {
      setIsDownloading(true);
      const { zip, saved, failed } = await buildArchive(folderId, courseCode);
      if (!saved) {
        if (failed) toast.error("No files could be downloaded. Try again.");
        else toast.info("Folder is empty. Nothing to download.");
        return;
      }
      const zipBlob = await zip.generateAsync({
        type: "blob",
        compression: "DEFLATE",
        compressionOptions: { level: 6 },
      });

      saveAs(zipBlob, `${folderName}.zip`);

      if (failed) {
        toast.warning(
          `Incomplete ZIP. Included ${saved} file${saved === 1 ? "" : "s"}, skipped ${failed} item${failed === 1 ? "" : "s"}.`,
        );
      } else {
        toast.success("Folder ready for download.");
      }
    } catch {
      toast.error("Couldn’t prepare the folder. Try again.");
    } finally {
      setIsDownloading(false);
    }
  };

  if (!folderId && isMobileView) return null;
  return (
    <>
      <div className="folder-info">
        <div className="info">
          {!isMobileView && <p className="path">{path}</p>}
          <div className="curr-folder" key={folderId || name}>
            {parent && (
              <button
                type="button"
                className="folder-back-btn"
                onClick={() => navigate(`/browse/${courseCode}/${parent._id}`)}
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
            {currentFolder && (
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
                  : totalSubtreeFiles === 0
                    ? "EMPTY"
                    : `${totalSubtreeFiles} ${totalSubtreeFiles === 1 ? "FILE" : "FILES"}`}
              </span>
            )}
          </div>
        </div>

        {!isMobileView && (
          <div className="main-actions">
            <button type="button" className="btn" onClick={onShare}>
              <span className="icon share-icon" />
              Share
            </button>
            {folderId && (
              <>
                <button
                  className="btn download"
                  onClick={() => downloadAndSaveFolder(folderId, name)}
                  title="Download entire folder as ZIP"
                  disabled={isDownloading}
                >
                  <span className="icon download-icon"></span>
                  <span className="text" aria-live="polite">
                    {isDownloading ? "Preparing…" : "Download"}
                  </span>
                </button>

                {!isReadOnlyCourse && canDownload && (
                  <button className="btn primary" onClick={contributionHandler}>
                    <span className="icon plus-icon"></span>
                    <span className="text">
                      {isBR ? "Add File" : "Contribute"}
                    </span>
                  </button>
                )}

                {!isReadOnlyCourse && isBR && !canDownload && (
                  <button
                    className="btn primary"
                    onClick={handleCreateFolder}
                    disabled={isAdding}
                  >
                    <span className="icon plus-icon"></span>
                    <span className="text">
                      {isAdding ? "Creating..." : "Add Folder"}
                    </span>
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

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
