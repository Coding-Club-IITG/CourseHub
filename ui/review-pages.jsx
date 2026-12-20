import "./review-pages.css";

export function ReviewPages({ page, next, label = "Review pages" }) {
  if (page.number === 1 && !next) return null;
  return (
    <nav aria-label={label} className="review-pager">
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
