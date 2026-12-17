import { ConfirmDialog } from "./ui/modal";
import { Button } from "./ui/button";
import { useState } from "react";
import { handleContribution, getFileDownloadUrl } from "@/apis/courses";
import { toast } from "../feedback";
import { Link } from "react-router-dom";
import { FiDownload } from "react-icons/fi";
import { Badge } from "./ui/badge";
import { fileDetails, visibleFilename } from "../../../ui/filename";

const updated = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});
function fileCount(n) {
  return n === 1 ? "1 file" : n + " files";
}

function Submission({ contribution, onDownload, onReview }) {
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
            {pending} pending {pending === 1 ? "file" : "files"} ·{" "}
            {files.length - pending} already published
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
        const { stem, extension, contributor } = fileDetails(file.name);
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
              {file.webUrl && (
                <Button asChild variant="ghost" size="sm">
                  <a
                    href={file.webUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`View ${name}`}
                  >
                    View
                  </a>
                </Button>
              )}
              {file.fileId && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Download ${name}`}
                  onClick={() => onDownload(file.fileId)}
                >
                  <FiDownload /> Download
                </Button>
              )}
            </div>
          </div>
        );
      })}
      {pending > 0 && (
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
  const pending =
    review?.contribution.files?.filter((f) => !f.isVerified) ?? [];
  const onDownload = async (fileId) => {
    try {
      const data = await getFileDownloadUrl(fileId);
      if (!data?.url) throw new Error("Missing link");
      window.location.assign(data.url);
    } catch {
      toast.error("Failed to get download link.");
    }
  };

  return (
    <div className="space-y-5">
      {contributions.map((contribution) => (
        <Submission
          key={contribution.contributionId}
          contribution={contribution}
          onDownload={onDownload}
          onReview={(action) => setReview({ contribution, action })}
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
              review.contribution.contributionId,
              review.action,
            )
          }
          onSuccess={() => {
            setReview(null);
            toast.success(
              rejecting ? "Contribution rejected." : "Contribution approved.",
            );
            onReviewed(review.contribution.contributionId);
          }}
          failure="Couldn’t save this review. Try again."
        >
          <p className="font-bold text-foreground mb-2">
            {review.contribution.courseCode}
          </p>
          <p>
            {rejecting
              ? "Pending files will be permanently deleted. Published files will be kept. This cannot be undone."
              : "The pending files will be published."}
          </p>
          <ul className="mt-3 list-disc pl-4">
            {pending.map((f) => (
              <li key={f._id}>{visibleFilename(f.name)}</li>
            ))}
          </ul>
        </ConfirmDialog>
      )}
    </div>
  );
}
