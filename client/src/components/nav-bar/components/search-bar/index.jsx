import "./styles.scss";
import { useState, useRef } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { capitalise } from "../../../../utils/capitalise";

const normalizeCode = (code) => code?.replaceAll(" ", "").toLowerCase();

const SearchBar = () => {
  const input = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const user = useSelector((state) => state.user.user);
  const result =
    query &&
    [
      ...(user.courses || []),
      ...(user.previousCourses || []).flatMap(
        (semester) => semester.courses || [],
      ),
      ...(user.readOnly || []),
    ].find((course) => normalizeCode(course?.code) === query);

  const dismiss = () => {
    input.current.focus();
    setOpen(false);
  };
  return (
    <div
      className="course-search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") dismiss();
      }}
    >
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(normalizeCode(input.current.value));
          setOpen(true);
        }}
      >
        <input
          ref={input}
          name="course"
          className="searchTerm"
          placeholder="Search your courses by code"
          aria-label="Search your courses by full code"
          onFocus={() => setOpen(true)}
          onChange={() => {
            setOpen(true);
            setQuery("");
          }}
        />
        <button type="submit" aria-label="Search" className="search-img" />
      </form>
      {open && (
        <div className="search-results">
          <div role="status">
            {result ? (
              <Link
                className="search-match"
                to={`/browse/${encodeURIComponent(result.code.toUpperCase())}`}
              >
                <strong>{result.code.toUpperCase()}</strong>{" "}
                {capitalise(result.name || "")}
              </Link>
            ) : (
              <>
                {query && <strong>No matching course. </strong>}
                Enter a full code like CS201 to search your current, previous
                and read-only courses. Use Add Course on the dashboard to search
                the catalog.
              </>
            )}
          </div>
          <button type="button" className="close-search" onClick={dismiss}>
            Close
          </button>
        </div>
      )}
    </div>
  );
};
export default SearchBar;
