import { useEffect, useRef, useState } from "react";
import "./review-pages.css";

export function useReviewPages() {
  const [pages, setPages] = useState([null]);
  const heading = useRef(null);
  const focusOnLoad = useRef(false);
  function navigate(next) {
    focusOnLoad.current = true;
    setPages(next);
  }
  return {
    heading,
    focusOnLoad,
    cursor: pages.at(-1),
    number: pages.length,
    back: () => navigate(pages.slice(0, -1)),
    forward: (cursor) => navigate([...pages, cursor]),
  };
}

export function ReviewPages({ page, next }) {
  const { heading, focusOnLoad } = page;
  useEffect(() => {
    if (!focusOnLoad.current) return;
    focusOnLoad.current = false;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }, [heading, focusOnLoad, page.cursor]);

  if (page.number === 1 && !next) return null;
  return (
    <nav aria-label="Review pages" className="review-pager">
      <button
        type="button"
        aria-label="Previous page"
        disabled={page.number === 1}
        onClick={page.back}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="m14.5 5-7 7 7 7" />
        </svg>
        Previous
      </button>
      <span aria-current="page">Page {page.number}</span>
      <button
        type="button"
        aria-label="Next page"
        className="next"
        disabled={!next}
        onClick={() => page.forward(next)}
      >
        Next
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="m9.5 5 7 7-7 7" />
        </svg>
      </button>
    </nav>
  );
}
