import Icon from "../../../../../../ui/icon";
import feedback from "@/assets/icons/feedback.svg";
import retryIcon from "@/assets/icons/retry.svg";
import dismiss from "@/assets/icons/dismiss.svg";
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
            <Icon src={feedback} size={16} />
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
            <Icon src={retryIcon} />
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
          <Icon src={dismiss} size={16} />
        </button>
      </div>
    </ContributionRow>
  );
}
