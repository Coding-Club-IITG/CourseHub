import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { clearRejection, getRejections } from "../../../../api/contribution";
import { toast } from "../../../../feedback";
import { browsePath } from "../../../../router-utils/destination";
import { ContributionRow } from "./contribution-card";
import "./rejections.scss";

export function useRejections() {
  const [rows, setRows] = useState();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    getRejections()
      .then(({ data }) => {
        if (active) setRows(Array.isArray(data) ? data : null);
      })
      .catch(() => {
        if (active) setRows(null);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  return {
    rows: rows ?? [],
    loading: rows === undefined,
    failed: rows === null,
    retry: () => retry((v) => v + 1),
    clear: async (id) => {
      await clearRejection(id);
      setRows((current) => current.filter((row) => row._id !== id));
    },
  };
}

export function RejectionCard({ row, onClear }) {
  const [clearing, setClearing] = useState(false);
  const { _id, at, courseCode, name, reason, parentFolder } = row;
  const Retry = onClear ? Link : "span";
  const title = name || "Previous submission";
  async function clear() {
    setClearing(true);
    try {
      await onClear(_id);
    } catch {
      setClearing(false);
      toast.error("Couldn't clear feedback. Please try again.");
    }
  }
  return (
    <ContributionRow
      target="rejected"
      at={at}
      courseCode={courseCode}
      className="rejection"
    >
      <div className="content">
        <div className="file-title">
          <strong>{title}</strong>
          <span className="state-tag rejected">Rejected</span>
        </div>
        {reason && (
          <p className="comment">
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 2-2ZM7 9h10M7 13h6" />
            </svg>
            <span>{reason}</span>
          </p>
        )}
      </div>
      <div className="retry-controls">
        {courseCode && parentFolder && (
          <Retry
            className="ch-action retry-folder"
            aria-label={`Retry ${title} in its original folder`}
            to={onClear ? browsePath(courseCode, parentFolder) : undefined}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M3 4v6h6 M3.5 10A9 9 0 1 1 5 18" />
            </svg>
            Retry
          </Retry>
        )}
        <button
          type="button"
          className="dismiss"
          disabled={clearing}
          aria-label={`Clear feedback for ${title}`}
          title="Clear feedback"
          onClick={onClear && clear}
        >
          <svg aria-hidden="true" viewBox="0 0 18 18">
            <path d="m3 3 12 12M15 3 3 15" />
          </svg>
        </button>
      </div>
    </ContributionRow>
  );
}
