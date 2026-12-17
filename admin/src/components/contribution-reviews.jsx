import { ConfirmDialog } from "./ui/modal";
import { Button } from "./ui/button";
import { useState } from "react";
import { handleContribution, getFileDownloadUrl } from "@/apis/courses";
import { toast } from "../feedback";
import { FiFile, FiCheck, FiX, FiEye, FiDownload } from "react-icons/fi";

const fileTool =
  "inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:border-slate-300 hover:bg-slate-50";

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
    <div className="space-y-3">
      {contributions.map((contribution) => (
        <div
          key={contribution.contributionId}
          className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 px-3.5 py-3"
        >
          <span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-lg bg-amber-50 text-base text-amber-700">
            <FiFile />
          </span>
          <div className="min-w-0 basis-60 grow wrap-anywhere">
            <div className="text-xs font-semibold uppercase text-blue-700">
              {contribution.courseCode}
            </div>
            {contribution.files && contribution.files.length > 0 ? (
              <div className="mt-1 flex flex-col gap-1">
                {contribution.files.map((file) => (
                  <div
                    key={file._id}
                    className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-1 last:border-0"
                  >
                    <span className="text-sm font-medium text-slate-900">
                      {file.name}
                    </span>
                    {file.isVerified ? (
                      <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs font-semibold text-green-700">
                        Published
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                        Pending
                      </span>
                    )}
                    {file.webUrl && (
                      <a
                        href={file.webUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={fileTool}
                      >
                        <FiEye /> View
                      </a>
                    )}
                    {file.fileId && (
                      <button
                        onClick={() => onDownload(file.fileId)}
                        className={fileTool}
                      >
                        <FiDownload /> Download
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-1 text-sm text-slate-500">
                {contribution.contributionId} (no files)
              </div>
            )}
            <div className="mt-1 text-xs text-slate-500">Awaiting review</div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => setReview({ contribution, action: "approve" })}
              className="bg-success text-white hover:bg-success/90"
            >
              <FiCheck /> Approve
            </Button>
            <Button
              onClick={() => setReview({ contribution, action: "reject" })}
              variant="outline"
              className="text-danger"
            >
              <FiX /> Reject
            </Button>
          </div>
        </div>
      ))}
      {review && (
        <ConfirmDialog
          title={
            (rejecting ? "Reject" : "Approve") +
            " " +
            review.contribution.courseCode +
            " contribution?"
          }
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
          <p>
            {rejecting
              ? "Pending files will be permanently deleted. Published files will be kept. This cannot be undone."
              : "The pending files will be published."}
          </p>
          <ul className="mt-3 list-disc pl-4">
            {pending.map((f) => (
              <li key={f._id}>{f.name}</li>
            ))}
          </ul>
        </ConfirmDialog>
      )}
    </div>
  );
}
