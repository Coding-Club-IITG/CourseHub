import { fileUrl } from "../../../../../api/file";
import { FileStatus } from "../../../../../components/ui/file-status";
import { fileDetails } from "../../../../../utils/format-file";
import "./styles.scss";
import { FileReviewDialog } from "../../../../../components/ui/file-review-dialog";
import * as date from "date-and-time";
import { useState } from "react";

const datePattern = date.compile("DD MMM YYYY   hh:mm A");

export function ContributionRow({
  at,
  courseCode,
  children,
  target,
  className = "",
}) {
  return (
    <div data-tour={target} className={`main_card ${className}`}>
      <div className="path">
        <p>{date.format(new Date(at), datePattern)}</p>
        {courseCode && <p>{courseCode}</p>}
      </div>
      {children}
    </div>
  );
}

export default function ContributionCard(props) {
  const [review, setReview] = useState(null);
  const { stem, extension, contributor } = fileDetails(props.file);
  return (
    <ContributionRow
      target="contribution"
      at={props.uploadDate}
      courseCode={props.courseCode}
    >
      <div className="content">
        <a
          className="file-link"
          href={props.file._id ? fileUrl(props.file._id, "preview") : undefined}
          target="_blank"
          rel="noreferrer"
        >
          {stem}
          {extension}
        </a>
        <p>By {contributor}</p>
      </div>
      {props.isBR ? (
        <div className="br_btn" data-tour="review">
          <button
            type="button"
            className="ch-action success"
            onClick={props.onReviewed && (() => setReview("verify"))}
          >
            Approve
          </button>
          <button
            type="button"
            className="ch-action danger"
            onClick={props.onReviewed && (() => setReview("delete"))}
          >
            Delete
          </button>
        </div>
      ) : (
        <FileStatus verified={props.file.isVerified} />
      )}
      {review && (
        <FileReviewDialog
          action={review}
          file={props.file}
          courseCode={props.courseCode}
          onReviewed={props.onReviewed}
          onCancel={() => setReview(null)}
        />
      )}
    </ContributionRow>
  );
}
