import Icon from "./icon";
import chevron from "./assets/icons/chevron-right.svg";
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
        <Icon src={chevron} />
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
        <Icon src={chevron} />
      </button>
    </nav>
  );
}
