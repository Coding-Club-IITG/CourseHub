import { useState } from "react";
export function useReviewPages() {
  const [pages, setPages] = useState([null]);
  return {
    cursor: pages.at(-1),
    number: pages.length,
    back: () => setPages((p) => (p.length > 1 ? p.slice(0, -1) : p)),
    forward: (cursor) => setPages((p) => [...p, cursor]),
  };
}
export function ReviewPages({ page, next }) {
  if (page.number === 1 && !next) return null;
  return (
    <nav
      aria-label="Review pages"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "1rem",
        padding: "1rem",
      }}
    >
      {page.number > 1 && (
        <button type="button" onClick={page.back}>
          Previous page
        </button>
      )}
      <span>Page {page.number}</span>
      {next && (
        <button type="button" onClick={() => page.forward(next)}>
          Next page
        </button>
      )}
    </nav>
  );
}
