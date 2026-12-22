import { ActionDialog, Dialog } from "../../components/ui/dialog";
import Loader from "../../../../ui/loader";
import { useEffect, useMemo, useRef, useState } from "react";
import "./styles.scss";
import {
  CreateNewContribution,
  uploadContributionFile,
} from "../../api/contribution";
import { useDispatch, useStore } from "react-redux";
import { toast } from "../../feedback";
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
const MAX_FILES = 40;
const complete = (item) => item.state.status === "uploaded";
const invalid = (item) => item.size > MAX_SIZE;

function checkNames(items, children) {
  const folder = new Set(
    children.map((file) => filenameKey(visibleFilename(file))),
  );
  const occupied = new Set(folder);
  // Reserve uploaded names first, even if new files appear earlier
  const pending = [];
  for (const item of items) {
    if (complete(item)) occupied.add(filenameKey(item.name));
    else if (!invalid(item)) pending.push(item);
  }
  const reserved = new Set(occupied);
  for (const item of pending) reserved.add(filenameKey(item.name));
  const duplicates = new Map();
  for (const item of pending) {
    const name = item.name;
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

function uploadError(error) {
  const message = error.response?.data?.message;
  if (typeof message !== "string") return;
  if (message.includes("Finish an active upload"))
    return "Two files are uploading. Retry when one finishes.";
  if (message.includes("Unsupported or invalid file format"))
    return "Check the file type and contents. Encrypted archives are unsupported.";
  if (message.includes("Upload needs manual review"))
    return "This upload needs review. Contact an admin before sending it again.";
  if (message.includes("Invalid filename"))
    return "Choose a shorter filename without reserved or special characters.";
}

const Contributions = ({ isBR, onClose }) => {
  const store = useStore();
  // Retry in the original folder even if the user has moved on
  const [{ currentFolder, currentCourseCode }] = useState(() => {
    const { currentFolder, currentCourseCode } = store.getState().fileBrowser;
    return { currentFolder, currentCourseCode };
  });
  const picker = useRef(null);
  const activeUpload = useRef(null);
  const dispatch = useDispatch();
  const [isUploading, setIsUploading] = useState(false);
  const [fileItems, setFileItems] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [fileFeedback, setFileFeedback] = useState("");
  const [fileProgress, setFileProgress] = useState({});
  const [pond, setPond] = useState(null);
  const [unavailable, setUnavailable] = useState(false);

  // Open the real dialog immediately
  useEffect(() => {
    let active = true;
    import("filepond")
      .then(({ createFilePondEntryTree }) => {
        if (active) setPond(createFilePondEntryTree());
      })
      .catch(() => {
        if (active) setUnavailable(true);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => pond?.on("updateEntries", setFileItems), [pond]);
  useEffect(() => () => activeUpload.current?.abort(), []);

  function addFiles(files) {
    if (!pond || !files?.length || activeUpload.current) return;
    if (pond.entries.length + files.length > MAX_FILES) {
      setFileFeedback(`You can select a maximum of ${MAX_FILES} files.`);
      return;
    }
    setFileFeedback("");
    pond.insertEntries(
      Array.from(files, (src) => ({
        src,
        state: { operationId: crypto.randomUUID() },
      })),
    );
  }

  function removeFile(id) {
    if (activeUpload.current) return;
    pond.removeEntries(id);
    setFileFeedback("");
  }

  const { duplicates, occupied } = useMemo(
    () => checkNames(fileItems, currentFolder.children || []),
    [fileItems, currentFolder.children],
  );
  const totalFiles = fileItems.length;
  const pending = fileItems.filter((item) => !complete(item));
  const uploaded = totalFiles - pending.length;
  const invalidCount = fileItems.filter(invalid).length;
  const canSubmit =
    duplicates.size === 0 && pending.length > 0 && !invalidCount;
  const failed = pending.some((item) => item.state.status === "failed");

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
    addFiles(event.dataTransfer.files);
  };

  async function handleSubmit() {
    if (activeUpload.current || !canSubmit) return;
    const controller = new AbortController();
    activeUpload.current = controller;
    const { signal } = controller;
    setIsUploading(true);
    setFileFeedback("");
    setFileProgress({});
    try {
      const fresh = pending.filter(({ state }) => !state.contributionId);
      let contributionId;
      if (fresh.length) {
        const { data } = await CreateNewContribution(
          {
            parentFolder: currentFolder._id,
            courseCode:
              currentCourseCode ||
              currentFolder.courses?.[0] ||
              currentFolder.course,
            description: "default",
            count: fresh.length,
          },
          signal,
        );
        if (!data.contributionId) throw new Error("Missing contribution");
        contributionId = data.contributionId;
        for (const { id } of fresh)
          pond.updateEntry(id, { state: { contributionId } });
      }
      // Two workers share the queue
      // Retries reuse upload IDs and skip completed files
      const queue = pending.values();
      let anyFailed = false;
      async function worker() {
        for (const { id, file, name, state } of queue) {
          if (signal.aborted) return;
          pond.updateEntry(id, { state: { status: "uploading" } });
          try {
            await uploadContributionFile({
              contributionId: state.contributionId ?? contributionId,
              file,
              name,
              operationId: state.operationId,
              signal,
              onUploadProgress: ({ progress }) => {
                if (progress != null && activeUpload.current === controller)
                  setFileProgress((prev) => ({ ...prev, [id]: progress }));
              },
            });
            pond.updateEntry(id, { state: { status: "uploaded" } });
          } catch (error) {
            if (signal.aborted) return;
            anyFailed = true;
            pond.updateEntry(id, { state: { status: "failed" } });
            const message = uploadError(error);
            if (message) setFileFeedback(message);
          }
        }
      }
      await Promise.all([worker(), worker()]);
      if (anyFailed || signal.aborted) return;
      const files = totalFiles === 1 ? "File" : "Files";
      toast.success(
        isBR
          ? `${files} published.`
          : `${files} uploaded. Awaiting BR approval.`,
      );
      refreshFolder();
      onClose();
    } catch {
      if (signal.aborted) return;
      setFileFeedback(
        "Couldn't start this upload. Your selection is saved here. Try again.",
      );
    } finally {
      activeUpload.current = null;
      setIsUploading(false);
    }
  }

  if (unavailable)
    return (
      <ActionDialog
        title="Couldn't load the uploader"
        description="Check your connection and reload the page to try again."
        confirm="Reload"
        onConfirm={() => window.location.reload()}
        onCancel={onClose}
      />
    );

  return (
    <Dialog
      className="upload-modal"
      titleId="upload-title"
      busy={isUploading}
      onClose={closeDialog}
    >
      <div
        className="upload-dialog"
        onPaste={(event) => {
          if (!event.clipboardData.files.length) return;
          event.preventDefault();
          addFiles(event.clipboardData.files);
        }}
      >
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
              if (pond && !isUploading) setIsDragging(true);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget))
                setIsDragging(false);
            }}
            onDrop={handleDrop}
          >
            {!pond ? (
              <Loader text="Loading uploader…" />
            ) : (
              <>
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
                  onClick={() => picker.current?.click()}
                >
                  Browse files
                </button>
                {totalFiles === 0 && (
                  <p className="upload-limit">Max 50 MB per file</p>
                )}
              </>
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
              const name = item.name;
              if (duplicates.has(item.id))
                return (
                  <DuplicateFile
                    key={item.id}
                    name={name}
                    {...duplicates.get(item.id)}
                    occupied={occupied}
                    onSkip={() => removeFile(item.id)}
                    onRename={(name) => pond.updateEntry(item.id, { name })}
                  />
                );

              const tooLarge = invalid(item);
              const failed = item.state.status === "failed";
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
                      {formatFileSize(item.size)}
                      {tooLarge
                        ? " · Too large, max 50 MB"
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
                      onClick={() => removeFile(item.id)}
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
          {!isUploading && failed && !fileFeedback && (
            <p className="upload-feedback" role="alert">
              Some files failed. Retry or remove them.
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
                  supported.
                </li>
                <li>Keep this window open while files upload.</li>
                <li>
                  {isBR
                    ? "Your files are published as soon as they finish uploading."
                    : "Branch Representative approval is needed before others see them."}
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
        <input
          ref={picker}
          type="file"
          hidden
          multiple
          disabled={isUploading}
          onChange={(event) => {
            addFiles(event.target.files);
            event.target.value = "";
          }}
        />
      </div>
    </Dialog>
  );
};

export default Contributions;
