import { timeZone } from "../../../ui/academic.mjs";
import { RejectionReason } from "../../../ui/rejection-reason";
import { fileUrl } from "../../../ui/file-url";
import { ConfirmDialog } from "./ui/modal";
import { Button } from "./ui/button";
import { useState } from "react";
import { handleContribution } from "@/apis/courses";
import { toast } from "../feedback";
import { Link } from "react-router-dom";
import { FiDownload } from "react-icons/fi";
import { Badge } from "./ui/badge";
import { fileDetails, visibleFilename } from "../../../ui/filename";

const updated = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone,
});
function fileCount(n) {
  return n === 1 ? "1 file" : n + " files";
}

function Submission({ contribution, onReview }) {
  const { courseCode, files = [], updatedAt } = contribution;
  const pending = files.filter((f) => !f.isVerified).length;
  const date = updatedAt && new Date(updatedAt);
  return (
    <article className="border rounded-xl overflow-hidden wrap-anywhere">
      <header className="flex flex-wrap justify-between items-center gap-2 p-4 sm:px-5">
        <div>
          <h2 className="font-bold text-xl">
            <Link
              className="hover:underline"
              to={`/admin/courses/${encodeURIComponent(courseCode)}`}
            >
              {courseCode}
            </Link>
          </h2>
          <p className="text-muted-foreground">
            {pending} pending {pending === 1 ? "file" : "files"}
            {contribution.pageOnly
              ? " on this page"
              : " · " + (files.length - pending) + " already published"}
          </p>
        </div>
        {date && Number.isFinite(date.getTime()) && (
          <time
            className="text-muted-foreground text-sm"
            dateTime={date.toISOString()}
          >
            Updated {updated.format(date)} IST
          </time>
        )}
      </header>
      {files.map((file) => {
        const { stem, extension, contributor } = fileDetails(file);
        const name = stem + extension;
        return (
          <div
            key={file._id}
            className={`flex flex-wrap items-center gap-3 px-4 sm:px-5 py-3 border-t ${file.isVerified ? "" : "bg-(--ch-warning-bg)/40"}`}
          >
            <div className="flex-1 min-w-0">
              <strong>{name}</strong>
              <p className="text-sm text-muted-foreground">{contributor}</p>
            </div>
            <Badge variant={file.isVerified ? "success" : "warning"}>
              {file.isVerified ? "Published" : "Pending"}
            </Badge>
            <div className="flex gap-1 max-[960px]:basis-full">
              {file._id && (
                <Button asChild variant="ghost" size="sm">
                  <a
                    href={fileUrl(file._id, "preview", true)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`View ${name}`}
                  >
                    View
                  </a>
                </Button>
              )}
              {file._id && (
                <Button asChild variant="ghost" size="sm">
                  <a
                    href={fileUrl(file._id, "download", true)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Download ${name}`}
                  >
                    <FiDownload /> Download
                  </a>
                </Button>
              )}
              {!file.isVerified && pending > 1 && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onReview("reject", [file])}
                    aria-label={"Reject " + name}
                  >
                    Reject
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => onReview("approve", [file])}
                    aria-label={"Approve " + name}
                  >
                    Approve
                  </Button>
                </>
              )}
            </div>
          </div>
        );
      })}
      {pending > 0 && pending <= 40 && (
        <footer className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5 border-t">
          <p className="text-muted-foreground text-sm">
            Only {pending === 1 ? "the pending file" : "pending files"} will
            change.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="text-danger"
              onClick={() => onReview("reject")}
            >
              Reject
            </Button>
            <Button onClick={() => onReview("approve")}>
              Approve {fileCount(pending)}
            </Button>
          </div>
        </footer>
      )}
    </article>
  );
}

export default function ContributionReviews({ contributions, onReviewed }) {
  const [review, setReview] = useState(null);
  const rejecting = review?.action === "reject";
  const pending = review?.files ?? [];

  return (
    <div className="space-y-5">
      {contributions.map((contribution) => (
        <Submission
          key={contribution._id}
          contribution={contribution}
          onReview={(
            action,
            files = contribution.files.filter((f) => !f.isVerified),
          ) => setReview({ contribution, action, files })}
        />
      ))}
      {review && (
        <ConfirmDialog
          title={`${rejecting ? "Reject" : "Approve"} ${fileCount(pending.length)}?`}
          confirm={rejecting ? "Reject" : "Approve"}
          positive={!rejecting}
          onCancel={() => setReview(null)}
          onConfirm={() =>
            handleContribution(
              review.contribution._id,
              review.action,
              pending,
              review.reason,
            )
          }
          onSuccess={({ count, skipped }) => {
            setReview(null);
            const message =
              fileCount(count) +
              (rejecting
                ? " rejected. Storage cleanup queued."
                : " published.");
            if (skipped.length)
              toast.warning(message + " Review the remaining files again.");
            else toast.success(message);
            onReviewed();
          }}
          failure="Couldn't save this review. Refresh and review the files again."
        >
          <p className="font-bold text-foreground mb-2">
            {review.contribution.courseCode}
          </p>
          <p>
            {rejecting
              ? "Only the listed files will be permanently removed. This cannot be undone."
              : "Only the listed files will be published."}
          </p>
          <ul className="mt-3 list-disc pl-4">
            {pending.map((f) => (
              <li key={f._id}>{visibleFilename(f)}</li>
            ))}
          </ul>
          {rejecting && (
            <RejectionReason
              value={review.reason ?? ""}
              onChange={(reason) => setReview({ ...review, reason })}
            />
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}
