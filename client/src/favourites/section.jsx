import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSelector, useStore } from "react-redux";
import { Link } from "react-router-dom";
import { isPhone, subscribeToWidth } from "../../../ui/feedback";
import Loader from "../../../ui/loader";
import Container from "../components/container";
import LoadError from "../components/ui/load-error";
import { browsePath } from "../router-utils/destination";
import FileDisplay from "../screens/browse/components/file-display";
import { useFavourite } from "./star";
import { loadFavourites } from "./state";
import "./section.scss";

function Unavailable({ id }) {
  const { change, pending } = useFavourite(id);
  return (
    <div className="file-display unavailable">
      File unavailable
      <button
        type="button"
        disabled={pending}
        onClick={() => change(false, false)}
      >
        Remove
      </button>
    </div>
  );
}

function SavedFile({ item }) {
  if (item.unavailable) return <Unavailable id={item.id} />;
  const { id, code, folderId, path, name, size } = item;
  return (
    <FileDisplay
      file={{ _id: id, name, size, contributor: "", isVerified: true }}
      folderLink={
        <Link to={browsePath(code, folderId)} state={{ refreshCourse: true }}>
          {code} · {path.join(" / ")}
        </Link>
      }
    />
  );
}

const cardAction = ".view, .unavailable button";

function moveFocusBeforeRemoval(event, search) {
  const trigger = event.target.closest(".favourite-star, .unavailable button");
  if (!trigger?.matches(":focus-visible:not([aria-disabled=true])")) return;
  const card = trigger.closest(".file-display");
  const sibling = card.nextElementSibling ?? card.previousElementSibling;
  const target =
    sibling?.querySelector(cardAction) ??
    search ??
    document.querySelector(".dashboard .course-toggle") ??
    document.querySelector(".dashboard .coursecard.ADD");
  target?.focus({ preventScroll: true });
}

export default function Favourites() {
  const store = useStore();
  const { ids, pending, session, revision } = useSelector((s) => s.favourites);
  const [files, setFiles] = useState(new Map());
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const phone = useSyncExternalStore(subscribeToWidth, isPhone);
  const heading = useRef(null);
  const search = useRef(null);
  const grid = useRef(null);
  const missing = ids.some((id) => !files.has(id));
  const requested = missing ? revision : null;

  useEffect(() => {
    if (requested === null) return;
    let active = true;
    setError("");
    loadFavourites(store, session)
      .then(({ items }) => {
        if (active) setFiles(new Map(items.map((item) => [item.id, item])));
      })
      .catch((e) => {
        if (active) setError(e.message || "Couldn't load favourites.");
      });
    return () => {
      active = false;
    };
  }, [requested, session, store, attempt]);

  const visible = ids.filter((id) => pending[id] !== false).reverse();
  // Undo can put the card back while the server confirms the save
  for (const id of Object.keys(pending))
    if (pending[id] && files.has(id) && !ids.includes(id)) visible.unshift(id);
  if (!visible.length) return null;
  const term = query.trim().toLowerCase();
  const rows = visible
    .map((id) => files.get(id))
    .filter((item) => {
      if (!item) return false;
      if (!term) return true;
      if (item.unavailable) return "file unavailable".includes(term);
      return [item.name, item.code, ...item.path]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  const limit = phone ? 4 : 6;
  const shown = expanded || term ? rows : rows.slice(0, limit);

  return (
    <Container color="light" type="favourites">
      <section aria-labelledby="favourites-heading">
        <div className="favourites-heading">
          <h2
            className="section-title"
            id="favourites-heading"
            tabIndex={-1}
            ref={heading}
          >
            Favourites
          </h2>
          {(visible.length >= 8 || query) && (
            <input
              ref={search}
              type="search"
              value={query}
              placeholder="Find a file or course"
              aria-label="Search favourites"
              onChange={(event) => setQuery(event.target.value)}
            />
          )}
        </div>
        {missing && error ? (
          <LoadError message={error} onRetry={() => setAttempt(attempt + 1)} />
        ) : missing ? (
          <Loader text="Loading favourites…" />
        ) : !rows.length ? (
          <p role="status">
            No matching files.{" "}
            <button
              type="button"
              onClick={() => {
                setQuery("");
                search.current.focus();
              }}
            >
              Clear search
            </button>
          </p>
        ) : (
          <div
            className="files"
            id="favourite-files"
            ref={grid}
            onClickCapture={(event) =>
              moveFocusBeforeRemoval(
                event,
                visible.length > 1 ? search.current : null,
              )
            }
          >
            {shown.map((item) => (
              <SavedFile key={item.id} item={item} />
            ))}
          </div>
        )}
        {!missing && !term && rows.length > limit && (
          <button
            type="button"
            className="ch-action secondary"
            aria-controls="favourite-files"
            aria-expanded={expanded}
            onClick={(event) => {
              if (expanded) heading.current.focus();
              else if (event.currentTarget.matches(":focus-visible"))
                requestAnimationFrame(() =>
                  grid.current?.children[limit]
                    ?.querySelector(cardAction)
                    ?.focus(),
                );
              setExpanded(!expanded);
            }}
          >
            {expanded ? "Show fewer" : "Show all " + rows.length}
          </button>
        )}
      </section>
    </Container>
  );
}
