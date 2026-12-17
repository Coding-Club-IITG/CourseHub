import { useEffect, useId, useRef, useState } from "react";
import { Dialog } from "../../components/ui/dialog";
import { browsePath } from "../../router-utils/destination";
import { findParentFolder } from "../../utils/folder-utils";
import banner from "./assets/share-banner.svg";
import clipboard from "@/assets/icons/clipboard.svg";
import "./styles.scss";

export default function Share({ courseCode, folder, years, onClose }) {
  const titleId = useId(),
    linkId = useId();
  const input = useRef(null);
  const [course, setCourse] = useState(!folder);
  const [status, setStatus] = useState("");
  const year = years.some((y) => y._id === folder?._id);
  const label = course ? "Course" : year ? "Year" : "Folder";
  const parents = [courseCode];
  for (
    let parent = findParentFolder(years, folder?._id);
    parent;
    parent = findParentFolder(years, parent._id)
  )
    parents.splice(1, 0, parent.name);
  const link =
    window.location.origin + browsePath(courseCode, course ? null : folder._id);
  useEffect(() => {
    if (status !== "copied") return;
    const timer = setTimeout(() => setStatus(""), 2000);
    return () => clearTimeout(timer);
  }, [status]);
  async function copy() {
    setStatus("copying");
    try {
      await navigator.clipboard.writeText(link);
      setStatus("copied");
    } catch {
      input.current?.select();
      setStatus("manual");
    }
  }
  return (
    <Dialog titleId={titleId} onClose={onClose} className="share-dialog">
      <div className="ch-dialog-form">
        <button className="close-share" aria-label="Close" onClick={onClose}>
          ×
        </button>
        <div className="ch-dialog-context">
          {course ? courseCode : parents.join(" / ")}
        </div>
        <h2 id={titleId}>Share {course ? courseCode : folder.name}</h2>
        <p>
          People with access to this course can open the link after signing in.
        </p>
        {year && (
          <label className="whole-course">
            <input
              type="checkbox"
              disabled={status === "copying"}
              checked={course}
              onChange={(e) => {
                setCourse(e.target.checked);
                setStatus("");
              }}
            />
            Share the whole course
          </label>
        )}
        <label htmlFor={linkId}>{label} link</label>
        <input
          ref={input}
          id={linkId}
          value={link}
          readOnly
          onFocus={(e) => e.target.select()}
        />
        <button
          className="ch-action"
          onClick={copy}
          disabled={status === "copying"}
        >
          <img width="18" alt="" src={clipboard} />
          <span aria-live="polite">
            {status === "copied"
              ? "Link copied"
              : status === "copying"
                ? "Copying…"
                : "Copy link"}
          </span>
        </button>
        {status === "manual" && (
          <p className="ch-dialog-error" role="alert">
            Couldn’t copy automatically. Copy the selected link manually.
          </p>
        )}
        <img className="share-art" src={banner} alt="" />
      </div>
    </Dialog>
  );
}
