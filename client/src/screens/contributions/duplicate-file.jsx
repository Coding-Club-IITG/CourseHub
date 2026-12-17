import { useState } from "react";
import { filenameKey } from "../../utils/format-file";

export function DuplicateFile({
  name,
  source,
  suggestion,
  extension,
  occupied,
  onSkip,
  onRename,
}) {
  const [draft, setDraft] = useState(null);
  const value = draft ?? suggestion;
  const trimmed = value.trim();
  const candidate = trimmed + extension;
  const taken = occupied.has(filenameKey(candidate));
  const invalid =
    !trimmed ||
    trimmed === "." ||
    trimmed === ".." ||
    /[\\/:*?"<>|\u0000-\u001f]/.test(trimmed);
  return (
    <li className="upload-duplicate">
      <p>
        <strong>{name}</strong> is already in {source}. Choose another name or
        skip this file.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!invalid && !taken) onRename(candidate);
        }}
      >
        <label>
          <input
            aria-label={`New name for ${name}`}
            value={value}
            onChange={(event) => setDraft(event.target.value)}
          />
          {extension && <span title={extension}>{extension}</span>}
        </label>
        <button className="ch-action" type="submit" disabled={invalid || taken}>
          Rename
        </button>
        <button className="ch-action secondary" type="button" onClick={onSkip}>
          Skip
        </button>
      </form>
      {invalid || taken ? (
        <p role="alert">
          {invalid ? "Enter a valid filename." : "This name is already in use."}
        </p>
      ) : null}
    </li>
  );
}
