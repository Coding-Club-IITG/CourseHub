import { InvalidateCourses } from "../../../actions/file-browser-actions";
import { useRef, useState } from "react";
import { useStore } from "react-redux";
import { UpdateFolder } from "../../../actions/file-browser-actions";
import { toast } from "../../../feedback";
import removeIcon from "@/assets/icons/remove.svg";
import "./item-name.scss";

export function ItemButton({ label, path, children, className, ...props }) {
  return (
    <button
      type="button"
      className={`item-button ${className}`}
      aria-label={label}
      title={label}
      {...props}
    >
      {children ?? (
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          aria-hidden="true"
          stroke="currentColor"
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={path} />
        </svg>
      )}
    </button>
  );
}
export function DeleteItem({ name, onClick }) {
  return (
    <ItemButton
      className="delete-item"
      label={`Delete ${name}`}
      onClick={onClick}
    >
      <img src={removeIcon} alt="" width="20" height="20" />
    </ItemButton>
  );
}

export function ItemName({
  id,
  name,
  title = name,
  kind,
  onOpen,
  onRename,
  description,
}) {
  const store = useStore();
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pencil = useRef(null);
  const field = useRef(null);
  const Label = onOpen ? "button" : "span";
  const finish = (restore = true) => {
    setDraft(null);
    setError("");
    if (restore)
      requestAnimationFrame(() =>
        pencil.current?.focus({ preventScroll: true }),
      );
  };
  if (!onRename || draft === null)
    return (
      <div className="item-name">
        <Label
          type={onOpen ? "button" : undefined}
          className="item-label"
          title={title}
          aria-describedby={description}
          onClick={onOpen}
        >
          <span>{name}</span>
        </Label>
        {onRename && (
          <ItemButton
            ref={pencil}
            className="rename-item"
            label={`Rename ${name}`}
            path="M3 21l4.5-1L21 6.5 17.5 3 4 16.5 3 21ZM14.5 6l3.5 3.5"
            onClick={() => setDraft(name)}
          />
        )}
      </div>
    );
  const value = draft.trim();
  const invalid = !value
    ? "Enter a name"
    : kind === "file" && /[\\/:*?"<>|]/.test(value)
      ? "Invalid character"
      : "";
  const save = async (event) => {
    event.preventDefault();
    if (busy || invalid) return;
    if (value === name) return finish();
    setBusy(true);
    const folderId = store.getState().fileBrowser.currentFolder?._id;
    try {
      const { name: next, courses = [] } = await onRename(value);
      // The user may navigate or change another item while this request is in flight.
      const { currentFolder, currentCourseCode } = store.getState().fileBrowser;
      store.dispatch(
        InvalidateCourses(
          courses.filter(
            (code) =>
              currentFolder?._id !== folderId || code !== currentCourseCode,
          ),
        ),
      );
      if (currentFolder && currentFolder._id === folderId)
        store.dispatch(
          UpdateFolder({
            ...currentFolder,
            children: currentFolder.children.map((child) =>
              child._id === id ? { ...child, name: next } : child,
            ),
          }),
        );
      finish(field.current === document.activeElement);
      toast.success(kind === "folder" ? "Folder renamed." : "File renamed.");
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't save. Try again.");
      field.current?.focus();
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="item-name item-editor"
      onSubmit={save}
      aria-busy={busy}
      onBlur={(e) => {
        if (!busy && !e.currentTarget.contains(e.relatedTarget)) finish(false);
      }}
      onKeyDown={(e) => {
        if (busy || e.nativeEvent.isComposing) return;
        if (e.key === "Escape") {
          e.preventDefault();
          finish();
        } else if (e.key === "Enter" && e.target === field.current) {
          e.preventDefault();
          e.currentTarget.requestSubmit();
        }
      }}
    >
      <span className="name-draft" data-value={draft || " "}>
        <textarea
          autoFocus
          rows={1}
          ref={field}
          spellCheck={false}
          readOnly={busy}
          aria-label="New name"
          maxLength={kind === "file" ? 200 : undefined}
          aria-invalid={!!(invalid || error)}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value.replace(/[\r\n]+/g, " "));
            setError("");
          }}
        />
      </span>
      <ItemButton
        className="save-item"
        type="submit"
        label={busy ? "Saving name" : "Save name"}
        disabled={!!invalid || busy}
        onMouseDown={(e) => e.preventDefault()}
        path="M4 12l5 5L20 6"
      />
      {(invalid || error) && <small role="alert">{invalid || error}</small>}
    </form>
  );
}
