import "./file-status.scss";
export function FileStatus({ verified, pill = false }) {
  return (
    <span
      className={`state-tag ${verified ? "approved" : "pending"}${pill ? " pill" : ""}`}
    >
      {pill && !verified && (
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      )}
      {verified ? "Verified" : "Pending"}
    </span>
  );
}
