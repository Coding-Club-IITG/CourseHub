import { canViewFile } from "../../../../utils/folder-utils";
import { isReadOnly } from "../../../../utils/user-courses";
import { FileStatus } from "../../../../components/ui/file-status";
import "./styles.scss";
import { useState, useId, useRef, useEffect } from "react";
import { fileDetails, formatFileSize } from "../../../../utils/format-file";
import { toast } from "../../../../feedback";
import { useDispatch, useSelector } from "react-redux";
import downloadIcon from "@/assets/icons/download-file.svg";
import {
  thumbnailSource,
  getThumbnail,
  fileUrl,
  renameFile,
} from "../../../../api/file";
import {
  RemoveFileFromFolder,
  UpdateFileVerificationStatus,
} from "../../../../actions/file-browser-actions.js";
import { FileReviewDialog } from "../../../../components/ui/file-review-dialog";
import { ItemName, ItemButton, DeleteItem } from "../item-name";
import { FileStar } from "../../../../favourites/star";

function Thumbnail({ url, fileId, type, approved }) {
  const [src, setSrc] = useState(url);
  const box = useRef(null);
  const renewed = useRef(false);
  const requested = useRef(false);
  useEffect(() => {
    if (src || !approved || !fileId || requested.current) return;
    let closed = false,
      timer;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || closed) return;
      observer.disconnect();
      requested.current = true;
      getThumbnail(fileId, true).then((next) => {
        if (closed) return;
        if (next && next !== url && !renewed.current) {
          setSrc(next);
          return;
        }
        // Give the thumbnail worker time to finish before one last try
        timer = setTimeout(async () => {
          const ready = await getThumbnail(fileId);
          if (!closed && ready && ready !== url) setSrc(ready);
        }, 3000);
      });
    });
    observer.observe(box.current);
    return () => {
      closed = true;
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [src, approved, fileId, url]);
  const recover = async () => {
    if (!approved || !fileId || renewed.current || requested.current) {
      setSrc(null);
      return;
    }
    renewed.current = true;
    const next = await getThumbnail(fileId);
    setSrc(next && next !== src ? next : null);
  };
  return (
    <div ref={box} className="img-preview">
      {src ? (
        <img
          loading="lazy"
          alt=""
          src={thumbnailSource(src)}
          referrerPolicy="no-referrer"
          crossOrigin={src.startsWith("/api/") ? "use-credentials" : undefined}
          onError={recover}
        />
      ) : (
        type || "File"
      )}
    </div>
  );
}
const FileDisplay = ({ file, isMobileView = false, folderLink }) => {
  const user = useSelector((state) => state.user.user);
  const [review, setReview] = useState(null);
  const details = fileDetails(file);
  const { extension } = details;
  const type = extension.slice(1).toUpperCase();
  const isLoggedIn = useSelector((state) => state.user?.loggedIn);
  const currCourseCode = useSelector(
    (state) => state.fileBrowser?.currentCourseCode,
  );
  const linked = useSelector(
    (state) => state.fileBrowser?.currentFolder?.courses,
  );
  const isReadOnlyCourse = isReadOnly(user, currCourseCode, linked);

  const canManage =
    !folderLink && !isMobileView && user?.isBR && !isReadOnlyCourse;
  const pending = user?.isBR && !file.isVerified;

  const download = useRef(null);
  const dispatch = useDispatch();

  if (!canViewFile(file, user?.isBR)) {
    return null;
  }
  const thumbnailUrl =
    typeof file.thumbnail === "string" ? file.thumbnail : file.thumbnail?.url;

  const handleRename = async (name) => (await renameFile(file._id, name)).file;
  const openFile = (action) => {
    if (!isLoggedIn) {
      toast.error("Please log in to " + action + " this file.");
      return;
    }
    // Open downloads separately so a failed request leaves the course open
    window.open(fileUrl(file._id, action), "_blank", "noopener,noreferrer");
  };

  return (
    <FileCard
      details={details}
      file={file}
      folderLink={folderLink}
      star={
        file.isVerified === true && (
          <FileStar id={file._id} name={details.stem} />
        )
      }
      download={download}
      openFile={openFile}
      canManage={canManage}
      pending={pending}
      setReview={setReview}
      handleRename={handleRename}
      thumbnail={
        <Thumbnail
          key={file._id + ":" + thumbnailUrl}
          approved={file.isVerified === true}
          url={thumbnailUrl}
          fileId={file._id}
          type={type}
        />
      }
    >
      {review && canManage && (
        <FileReviewDialog
          inBrowse
          action={review}
          file={file}
          courseCode={currCourseCode}
          onReviewed={() => {
            dispatch(
              review === "delete"
                ? RemoveFileFromFolder(file._id)
                : UpdateFileVerificationStatus(file._id, true),
            );
            setReview(null);
            // Move focus to Download once Verify disappears
            if (review === "verify")
              requestAnimationFrame(() =>
                download.current?.focus({ preventScroll: true }),
              );
          }}
          onCancel={() => setReview(null)}
        />
      )}
    </FileCard>
  );
};

export default FileDisplay;

export function FileCard({
  file,
  star,
  folderLink,
  details = fileDetails(file),
  thumbnail,
  canManage,
  pending,
  download,
  openFile,
  setReview,
  handleRename,
  children,
}) {
  const detailsId = useId();
  const { stem, extension, contributor } = details;
  const type = extension.slice(1).toUpperCase();
  return (
    <div className="file-display" data-tour={folderLink ? undefined : "file"}>
      <div className="file-preview">
        {thumbnail ?? <div className="img-preview">{type}</div>}
        <div
          className="file-tools"
          data-tour={pending && canManage ? "pending" : undefined}
        >
          <ItemButton
            ref={download}
            className="download"
            label={`Download ${stem}`}
            title="Download"
            onClick={() => openFile?.("download")}
          >
            <img src={downloadIcon} alt="" width="18" height="18" />
          </ItemButton>
          {canManage && (
            <DeleteItem name={stem} onClick={() => setReview?.("delete")} />
          )}
          {star}
          {canManage && pending && (
            <ItemButton
              className="verify"
              label={`Verify ${stem}`}
              title="Verify"
              onClick={() => setReview?.("verify")}
            >
              <span aria-hidden="true" />
            </ItemButton>
          )}
          {pending && <FileStatus pill />}
        </div>
        <button
          type="button"
          className="view"
          onClick={() => openFile?.("preview")}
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
        onOpen={folderLink ? () => openFile("preview") : undefined}
        onRename={canManage ? handleRename : undefined}
      />
      <div className="file-details" id={detailsId}>
        <span className="info">
          {type || "File"} · {formatFileSize(file.size)}
        </span>
        {folderLink ?? <span className="contributor">{contributor}</span>}
      </div>
      {children}
    </div>
  );
}
