import "./styles.scss";
import { FileReviewDialog } from "../../../../../components/ui/file-review-dialog";
import * as date from "date-and-time";
import { useState } from "react";

export default function ContributionCard(props) {
  const [review, setReview] = useState(null);
  const now = new Date(props.uploadDate);
  const pattern = date.compile(`DD MMM YYYY   hh:mm A`);
  const finalDate = date.format(now, pattern);
  return (
    <div className="main_card">
      <div className="path">
        <p>{finalDate}</p>
        <p>{props.courseCode}</p>
      </div>
      <p className="content">
        <a className="file-link" href={props?.file?.webUrl} target="_blank">
          {props?.file?.name}
        </a>
      </p>

      {props.isBR ? (
        <div className="br_btn">
          <button
            type="button"
            className="btn"
            onClick={() => setReview("verify")}
          >
            APPROVE
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setReview("delete")}
          >
            DELETE
          </button>
        </div>
      ) : (
        <span className="btn">
          {props.file.isVerified ? "APPROVED" : "PENDING"}
        </span>
      )}
      {review && (
        <FileReviewDialog
          action={review}
          file={props.file}
          folderId={props.parentFolder}
          courseCode={props.courseCode}
          onReviewed={props.onReviewed}
          onCancel={() => setReview(null)}
        />
      )}
    </div>
  );
}
