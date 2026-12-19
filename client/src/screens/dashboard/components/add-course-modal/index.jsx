import { useState } from "react";
import { useSelector } from "react-redux";
import { GetSearchResult } from "../../../../api/search";
import { ActionDialog } from "../../../../components/ui/dialog";
import { normalizeCode, userCourses } from "../../../../utils/user-courses";
import "./styles.scss";

export default function AddCourseModal({
  handleAddCourse,
  onCancel,
  initialQuery = "",
}) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState(null);
  const [nextPage, setNextPage] = useState(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const user = useSelector((state) => state.user.user);
  const known = new Set(userCourses(user).map((c) => normalizeCode(c.code)));
  const available = results?.filter((c) => !known.has(normalizeCode(c.code)));
  async function search(page = 1) {
    setPending("Searching…");
    setError("");
    if (page === 1) {
      setResults(null);
      setNextPage(null);
    }
    try {
      const words = /\d/.test(query)
        ? [query.replace(/\s+/g, "")]
        : query.trim().split(/\s+/);
      const { data } = await GetSearchResult(words, page);
      if (!Array.isArray(data?.results)) throw new Error();
      setResults((old) =>
        page === 1 ? data.results : [...old, ...data.results],
      );
      setNextPage(data.hasMore ? page + 1 : null);
    } catch {
      setError("Couldn't search the catalog. Try again.");
    } finally {
      setPending("");
    }
  }
  async function add(course) {
    setError("");
    setPending("Adding…");
    try {
      await handleAddCourse(course);
    } catch {
      setPending("");
      setError("Couldn't add the course. Select it to try again.");
    }
  }
  return (
    <ActionDialog
      title="Add a course"
      onCancel={onCancel}
      confirm="Search"
      pending={pending}
      busy={!!pending}
      disabled={!query.trim()}
      onConfirm={() => search()}
      error={error}
    >
      <div className="info-message">This course will be read only</div>
      <label htmlFor="catalog-query">Course name or code</label>
      <input
        id="catalog-query"
        disabled={!!pending}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setResults(null);
          setNextPage(null);
          setError("");
        }}
      />
      {results &&
        (!available.length ? (
          <p role="status">
            {results.length
              ? "These courses are already on your dashboard."
              : "No courses found."}
          </p>
        ) : (
          <div className="catalog-results">
            {available.map((course) => (
              <button
                type="button"
                key={course.code}
                disabled={!!pending}
                onClick={() => add(course)}
              >
                <strong>{course.code.toUpperCase()}</strong> {course.name}
              </button>
            ))}
          </div>
        ))}
      {nextPage && (
        <button
          type="button"
          className="btn"
          disabled={!!pending}
          onClick={() => search(nextPage)}
        >
          Show more courses
        </button>
      )}
    </ActionDialog>
  );
}
