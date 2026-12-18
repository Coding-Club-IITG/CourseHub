import { Dialog } from "../../components/ui/dialog";
import { FilePond, FileStatus } from "react-filepond";
import FilePondPluginFileValidateSize from "filepond-plugin-file-validate-size";
import { registerPlugin } from "react-filepond";
registerPlugin(FilePondPluginFileValidateSize);
import "filepond/dist/filepond.min.css";
import { useMemo, useRef, useState } from "react";
import "./styles.scss";
import { CreateNewContribution } from "../../api/contribution";
import { useDispatch, useStore } from "react-redux";
import { toast } from "../../feedback";
import server from "../../api/server";
import { UpdateFolder } from "../../actions/file-browser-actions";
import { fetchFolder } from "../../api/folder";

import { DuplicateFile } from "./duplicate-file";
import {
  filenameKey,
  visibleFilename,
  formatFileSize,
  splitFilename,
} from "../../utils/format-file";

const MAX_SIZE = 50 * 1024 * 1024;
const complete = (item) => item.status === FileStatus.PROCESSING_COMPLETE;
const invalid = (item) =>
  item.fileSize > MAX_SIZE || item.status === FileStatus.LOAD_ERROR;

const uploadName = (item) => item.getMetadata("uploadName") || item.filename;

function checkNames(items, children) {
  const folder = new Set(
    children.map((file) => filenameKey(visibleFilename(file))),
  );
  const occupied = new Set(folder);
  // New items may precede files already uploaded in this batch.
  const pending = [];
  for (const item of items) {
    if (complete(item)) occupied.add(filenameKey(uploadName(item)));
    else if (!invalid(item)) pending.push(item);
  }
  const reserved = new Set(occupied);
  for (const item of pending) reserved.add(filenameKey(uploadName(item)));
  const duplicates = new Map();
  for (const item of pending) {
    const name = uploadName(item);
    const key = filenameKey(name);
    if (!occupied.has(key)) {
      occupied.add(key);
      continue;
    }
    const [stem, extension] = splitFilename(name);
    let i = 2;
    let suggestion;
    do {
      suggestion = `${stem} (${i++})`;
    } while (reserved.has(filenameKey(suggestion + extension)));
    reserved.add(filenameKey(suggestion + extension));
    duplicates.set(item.id, {
      source: folder.has(key) ? "this folder" : "your selection",
      suggestion,
      extension,
    });
  }
  return { duplicates, occupied };
}

// FilePond puts the item's JSON metadata and binary file under the same key.
function applyUploadName(data) {
  const [metadata, file] = data.getAll("file");
  if (typeof metadata === "string" && file) {
    const { uploadName, operationId } = JSON.parse(metadata);
    data.set("file", file, uploadName || file.name);
    if (operationId) data.set("operationId", operationId);
  }
  return data;
}

const Contributions = ({ onClose }) => {
  const store = useStore();
  // Keep the duplicate check and every retry tied to the original destination.
  const [{ currentFolder, currentCourseCode }] = useState(() => {
    const { currentFolder, currentCourseCode } = store.getState().fileBrowser;
    return { currentFolder, currentCourseCode };
  });
  const contributionId = useRef(null);
  const dispatch = useDispatch();
  const [isUploading, setIsUploading] = useState(false);
  const [fileItems, setFileItems] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [fileFeedback, setFileFeedback] = useState("");
  const [fileProgress, setFileProgress] = useState({});
  const pond = useRef();

  const { duplicates, occupied } = useMemo(
    () => checkNames(fileItems, currentFolder.children || []),
    [fileItems, currentFolder.children],
  );
  const totalFiles = fileItems.length;
  const pending = fileItems.filter((item) => !complete(item));
  const uploaded = totalFiles - pending.length;
  const invalidCount = fileItems.filter(invalid).length;
  const canSubmit =
    duplicates.size === 0 &&
    pending.length > 0 &&
    pending.every(
      (item) =>
        !invalid(item) &&
        [FileStatus.IDLE, FileStatus.PROCESSING_ERROR].includes(item.status),
    );
  const failed = pending.some(
    (item) => item.status === FileStatus.PROCESSING_ERROR,
  );

  const refreshFolder = async () => {
    try {
      const folder = await fetchFolder(currentFolder._id, currentCourseCode);
      const browser = store.getState().fileBrowser;
      if (
        browser.currentFolder?._id !== currentFolder._id ||
        browser.currentCourseCode !== currentCourseCode
      )
        return;
      dispatch(UpdateFolder(folder));
    } catch {
      toast.warning(
        "Files uploaded. Refresh the folder to see the latest changes.",
      );
    }
  };
  const closeDialog = () => {
    if (isUploading) return;
    if (uploaded) refreshFolder();
    onClose();
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    if (isUploading || !event.dataTransfer.files.length) return;
    pond.current?.addFiles(Array.from(event.dataTransfer.files)).catch(() => {
      // FilePond's error and warning callbacks present feedback below the list.
    });
  };

  const syncFiles = () => setFileItems(pond.current?.getFiles() || []);

  async function handleSubmit() {
    if (isUploading || !canSubmit) return;
    setIsUploading(true);
    setFileFeedback("");
    try {
      // Keep this identity across new drafts for failed-only retries.
      for (const item of pending)
        if (!item.getMetadata("operationId"))
          item.setMetadata("operationId", crypto.randomUUID(), true);
      const { data } = await CreateNewContribution({
        parentFolder: currentFolder._id,
        courseCode:
          currentCourseCode ||
          currentFolder.courses?.[0] ||
          currentFolder.course,
        description: "default",
        count: pending.length,
      });
      if (!data.contributionId) throw new Error("Missing contribution");
      contributionId.current = data.contributionId;
      // Wait for every queued transfer before allowing another attempt.
      const results = await Promise.allSettled(
        pending.map((item) => pond.current.processFile(item.id)),
      );
      if (results.some((result) => result.status === "rejected")) {
        syncFiles();
        return;
      }
      toast.success("Files uploaded successfully!");
      refreshFolder();
      onClose();
    } catch {
      setFileFeedback(
        "Couldn’t start this upload. Your selection is saved here. Try again.",
      );
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <Dialog
      className="upload-modal"
      titleId="upload-title"
      busy={isUploading}
      onClose={closeDialog}
    >
      <div className="upload-dialog">
        <header className="upload-header">
          <h2 id="upload-title">Share your files</h2>
          <span
            className="upload-folder"
            title={currentFolder?.name || "Current folder"}
          >
            [{currentFolder?.name || "Current folder"}]
          </span>
          {!isUploading && (
            <button
              type="button"
              className="upload-close"
              aria-label="Close upload dialog"
              onClick={closeDialog}
            >
              <svg viewBox="0 0 18 18" aria-hidden="true">
                <path d="m3 3 12 12M15 3 3 15" />
              </svg>
            </button>
          )}
        </header>
        <div className="upload-body">
          <div
            hidden={isUploading}
            className={`upload-dropzone${isDragging ? " is-dragging" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              if (!isUploading) setIsDragging(true);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget))
                setIsDragging(false);
            }}
            onDrop={handleDrop}
          >
            {totalFiles === 0 && (
              <svg
                className="upload-empty-icon"
                viewBox="0 0 32 32"
                aria-hidden="true"
              >
                <path d="M16 22V4m-7 7 7-7 7 7M4 22v6h24v-6" />
              </svg>
            )}
            <div>
              <p>Drag &amp; drop files here</p>
              {totalFiles === 0 ? (
                <p className="upload-or">or</p>
              ) : (
                <p className="upload-limit">Max 50 MB per file</p>
              )}
            </div>
            <button
              type="button"
              className="ch-action secondary upload-browse"
              disabled={isUploading}
              onClick={() => pond.current?.browse()}
            >
              Browse files
            </button>
            {totalFiles === 0 && (
              <p className="upload-limit">Max 50 MB per file</p>
            )}
          </div>
          {totalFiles > 0 && (
            <div className="upload-count" role="status">
              {duplicates.size
                ? `${duplicates.size} duplicate ${duplicates.size === 1 ? "name" : "names"} to resolve`
                : isUploading || uploaded || failed
                  ? `${uploaded} of ${totalFiles} uploaded`
                  : `${totalFiles - invalidCount} of ${totalFiles} valid`}
            </div>
          )}
          <ul className="upload-file-list" aria-label="Selected files">
            {fileItems.map((item) => {
              const name = uploadName(item);
              if (duplicates.has(item.id))
                return (
                  <DuplicateFile
                    key={item.id}
                    name={name}
                    {...duplicates.get(item.id)}
                    occupied={occupied}
                    onSkip={() => pond.current.removeFile(item.id)}
                    onRename={(candidate) => {
                      item.setMetadata("uploadName", candidate, true);
                      syncFiles();
                    }}
                  />
                );

              const tooLarge = item.fileSize > MAX_SIZE;
              const failed =
                item.status === FileStatus.PROCESSING_ERROR ||
                item.status === FileStatus.LOAD_ERROR;
              const done = complete(item);
              const progress = done
                ? 1
                : Math.min(1, Math.max(0, fileProgress[item.id] || 0));
              return (
                <li
                  key={item.id}
                  className={`upload-file${tooLarge || failed ? " is-invalid" : ""}`}
                >
                  {tooLarge || failed ? (
                    <svg
                      className="upload-file-icon"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path d="M12 3 2 21h20L12 3Z" />
                      <path d="M12 9v5m0 3v1" />
                    </svg>
                  ) : (
                    <svg
                      className="upload-file-icon"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path d="M6 2h8l4 4v16H6V2Z" />
                      <path d="M14 2v5h4" />
                    </svg>
                  )}
                  <div className="upload-file-details">
                    <p className="upload-file-name" title={name}>
                      {name}
                    </p>
                    <p className="upload-file-meta">
                      {formatFileSize(item.fileSize)}
                      {tooLarge
                        ? " · Too large, max 50 MB"
                        : item.status === FileStatus.LOAD_ERROR
                          ? " · Couldn’t read file"
                          : failed
                            ? " · Upload failed"
                            : ""}
                    </p>
                  </div>
                  {isUploading ? (
                    <>
                      <span className="upload-progress-label">
                        {failed
                          ? "Failed"
                          : done
                            ? "Done"
                            : progress === 1
                              ? "Processing…"
                              : `${Math.round(progress * 100)}%`}
                      </span>
                      <div
                        className="upload-progress-track"
                        role="progressbar"
                        aria-label={`Upload progress for ${name}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(progress * 100)}
                        aria-valuetext={
                          done
                            ? "Done"
                            : failed
                              ? "Failed"
                              : progress === 1
                                ? "Processing"
                                : `${Math.round(progress * 100)}%`
                        }
                      >
                        <span style={{ width: `${progress * 100}%` }} />
                      </div>
                    </>
                  ) : done ? (
                    <span className="upload-done">Uploaded</span>
                  ) : (
                    <button
                      type="button"
                      className="upload-remove"
                      aria-label={`Remove ${name}`}
                      onClick={() => pond.current?.removeFile(item.id)}
                    >
                      <svg viewBox="0 0 18 18" aria-hidden="true">
                        <path d="m3 3 12 12M15 3 3 15" />
                      </svg>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {!isUploading && invalidCount > 0 && (
            <p className="upload-feedback" role="alert">
              Remove invalid files to continue.
            </p>
          )}
          {!isUploading && failed && (
            <p className="upload-feedback" role="alert">
              Some files failed. Retry or remove them. Uploaded files won’t be
              sent again.
            </p>
          )}
          {fileFeedback && (
            <p className="upload-feedback" role="alert">
              {fileFeedback}
            </p>
          )}
          {isUploading ? (
            <div className="upload-reminder" role="status">
              <strong>Please keep this window open</strong> until the upload
              finishes.
            </div>
          ) : (
            <div className="upload-notes">
              <ol>
                <li>
                  PDF, JPEG, PNG, WebP, DOCX, XLSX, PPTX, TXT, CSV and ZIP are
                  supported. Save text as UTF-8.
                </li>
                <li>Keep this window open while files upload.</li>
                <li>
                  Branch Representative approval is needed before others see
                  them.
                </li>
              </ol>
            </div>
          )}
        </div>
        <footer className="upload-footer">
          {!isUploading && (
            <button
              type="button"
              className="ch-action secondary upload-cancel"
              onClick={closeDialog}
            >
              {uploaded ? "Close" : "Cancel"}
            </button>
          )}
          <button
            type="button"
            className="ch-action upload-submit"
            disabled={!canSubmit || isUploading}
            onClick={handleSubmit}
          >
            {isUploading
              ? "Uploading…"
              : canSubmit
                ? `${failed || fileFeedback ? "Retry" : "Submit"} ${pending.length} ${pending.length === 1 ? "file" : "files"}`
                : "Submit"}
          </button>
        </footer>
        <div className="upload-engine" hidden aria-hidden="true">
          <FilePond
            name="file"
            allowMultiple={true}
            maxFileSize={MAX_SIZE}
            onupdatefiles={(items) => {
              setFileItems(items);
              setFileFeedback("");
            }}
            onaddfile={syncFiles}
            onprocessfile={syncFiles}
            onwarning={() =>
              setFileFeedback("You can select a maximum of 40 files.")
            }
            onprocessfileprogress={(file, progress) => {
              setFileProgress((previous) => ({
                ...previous,
                [file.id]: progress,
              }));
            }}
            onprocessfilestart={(file) => {
              setFileProgress((previous) => ({ ...previous, [file.id]: 0 }));
            }}
            maxFiles={40}
            maxParallelUploads={2}
            server={{
              url: `${server}/api/contribution/upload`,
              process: {
                ondata: applyUploadName,
                onerror: (body) => {
                  if (body?.includes("Finish an active upload"))
                    setFileFeedback(
                      "Two files are uploading. Retry when one finishes.",
                    );
                  if (body?.includes("Unsupported or invalid file format"))
                    setFileFeedback(
                      "Check the file type and contents. Encrypted archives are unsupported.",
                    );
                  if (body?.includes("Invalid filename"))
                    setFileFeedback(
                      "Choose a shorter filename without reserved or special characters.",
                    );
                  return "Upload failed";
                },
                withCredentials: true,
                headers: () => ({ "contribution-id": contributionId.current }),
              },
            }}
            instantUpload={false}
            allowProcess={false}
            allowRevert={false}
            allowBrowse={!isUploading}
            allowDrop={!isUploading}
            allowPaste={!isUploading}
            allowRemove={!isUploading}
            ref={pond}
          />
        </div>
      </div>
    </Dialog>
  );
};

export default Contributions;
