import Loader from "../../../../ui/loader";
import { useEffect, useId, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Dialog } from "../../components/ui/dialog";
import { GetSearchResult } from "../../api/search";
import { findCachedCourse } from "../../utils/course-cache";
import { LocationLabel, HelpIcon } from "../../../../ui/help";
import Action from "./action";

function cachedLevel(courses, { code, path }) {
  const course = findCachedCourse(courses, code);
  let item = course;
  const labels = [];
  for (const id of path) {
    item = item?.children?.find((f) => f._id === id);
    if (!item) return;
    labels.push(item.name);
  }
  if (item?.hasMore && item.childType !== "File") return;
  const children = item?.childType === "File" ? [] : item?.children;
  if (!Array.isArray(children) || children.some((f) => !f?._id || !f?.name))
    return;
  return { code: course.code, name: course.name, path, labels, children };
}

export default function Picker({ api, onClose, choose }) {
  const title = useId();
  const courses = useSelector((state) => state.fileBrowser.allCourseData);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState(null);
  const [location, setLocation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const seq = useRef(0);
  const box = useRef();
  useEffect(
    () => () => {
      seq.current++;
    },
    [],
  );
  async function run(fetchData, apply) {
    const n = ++seq.current;
    setBusy(true);
    setError("");
    try {
      const data = await fetchData();
      if (n === seq.current) {
        apply(data);
        box.current?.focus();
      }
    } catch (e) {
      if (n === seq.current)
        setError(
          e.response?.data?.message ||
            e.message ||
            "Couldn’t load courses. Try again.",
        );
    } finally {
      if (n === seq.current) setBusy(false);
    }
  }
  function search(page) {
    run(
      async () => (await GetSearchResult(query.trim().split(/\s+/), page)).data,
      (data) =>
        setResult({
          page,
          more: data.hasMore,
          items: [...(page > 1 ? result.items : []), ...data.results],
        }),
    );
  }
  function open(code, path) {
    const input = { code, path };
    run(
      () => cachedLevel(courses, input) ?? api("/folders", input),
      setLocation,
    );
  }
  const depth = location?.path.length;
  function back() {
    if (depth) open(location.code, location.path.slice(0, -1));
    else {
      setLocation(null);
      setError("");
    }
  }
  const items = location?.children ?? result?.items;
  return (
    <Dialog titleId={title} onClose={onClose} className="help-picker">
      <div className="ch-dialog-form">
        <h2 ref={box} tabIndex={-1} id={title}>
          {!location
            ? "Choose a course"
            : depth
              ? "Choose a folder"
              : "Choose a year"}
        </h2>
        {location ? (
          <LocationLabel reference={location} />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (query.trim() && !busy) search(1);
            }}
          >
            <label htmlFor={title + "-search"}>Course name or code</label>
            <input
              id={title + "-search"}
              placeholder="Search all courses"
              maxLength={128}
              value={query}
              onChange={(e) => {
                seq.current++;
                setBusy(false);
                setQuery(e.target.value);
                setResult(null);
                setError("");
              }}
            />
            <div className="ch-dialog-actions">
              <Action secondary icon="close" onClick={onClose}>
                Cancel
              </Action>
              <Action
                icon="search"
                type="submit"
                disabled={!query.trim() || busy}
              >
                Search
              </Action>
            </div>
          </form>
        )}
        {error && (
          <p className="ch-dialog-error" role="alert">
            {error}
          </p>
        )}
        {busy && <Loader />}
        {!busy && items?.length === 0 && (
          <p role="status">
            {!location
              ? "No matching courses."
              : !depth
                ? "No years available."
                : "No more folders."}
          </p>
        )}
        {items?.map((row) => (
          <button
            key={row._id || row.code}
            type="button"
            className="picker-option"
            disabled={busy}
            onClick={() =>
              location
                ? open(location.code, [...location.path, row._id])
                : open(row.code, [])
            }
          >
            {location ? (
              <HelpIcon name="folder" />
            ) : (
              <strong>{row.code}</strong>
            )}
            <span>{row.name}</span>
            <HelpIcon name="next" />
          </button>
        ))}
        {!location && result?.more && (
          <Action
            icon="add"
            secondary
            disabled={busy}
            onClick={() => search(result.page + 1)}
          >
            Show more courses
          </Action>
        )}
        {location && (
          <div className="ch-dialog-actions">
            <Action secondary icon="back" onClick={back} disabled={busy}>
              Back
            </Action>
            <Action secondary icon="close" onClick={onClose}>
              Cancel
            </Action>
            <Action
              icon="check"
              disabled={busy}
              onClick={() => {
                const { code, name, path, labels } = location;
                choose({ code, name, path, labels });
              }}
            >
              Use {depth === 0 ? "course" : depth === 1 ? "year" : "folder"}
            </Action>
          </div>
        )}
      </div>
    </Dialog>
  );
}
