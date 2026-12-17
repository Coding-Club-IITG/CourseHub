import { useState, useEffect } from "react";
import { fetchAllPendingContributions } from "@/apis/courses";
import { FiInbox } from "react-icons/fi";
import { ListError } from "@/components/ui/list-error";
import ContributionReviews from "@/components/contribution-reviews";

export default function PendingApprovals() {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const retry = () => {
    setResult(null);
    setRevision((v) => v + 1);
  };
  useEffect(() => {
    let active = true;
    fetchAllPendingContributions()
      .then((response) => {
        if (!Array.isArray(response?.pending))
          throw new Error("Invalid pending list");
        if (active) setResult({ pending: response.pending });
      })
      .catch(() => {
        if (active) setResult({ error: true });
      });
    return () => {
      active = false;
    };
  }, [revision]);
  const pending = result?.pending ?? [];
  const loading = !result;
  const loadError = result?.error;
  const pendingFileCount = pending.reduce(
    (total, contribution) =>
      total +
      (contribution.files || []).filter((file) => !file.isVerified).length,
    0,
  );

  return (
    <div className="p-3 sm:p-6 space-y-6">
      <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-gray-200/60 p-3 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Pending Approvals
          </h1>
          <p className="text-gray-600 mt-1">
            All unverified files across every course, awaiting review.
          </p>
        </div>
        {!loading && !loadError && (
          <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-700">
            {pendingFileCount} pending
          </span>
        )}
      </div>

      <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-gray-200/60 p-3 sm:p-6">
        {loading ? (
          <p className="text-sm text-slate-500">Loading pending approvals...</p>
        ) : loadError ? (
          <ListError title="Couldn’t load pending approvals" onRetry={retry} />
        ) : pending.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <FiInbox className="mb-3 text-3xl text-slate-300" />
            <div className="text-sm font-semibold text-slate-900">
              You're all caught up
            </div>
            <div className="mt-0.5 text-sm text-slate-500">
              No files are waiting for approval.
            </div>
          </div>
        ) : (
          <ContributionReviews
            contributions={pending}
            onReviewed={(id) =>
              setResult((current) => ({
                ...current,
                pending: current.pending.filter((c) => c.contributionId !== id),
              }))
            }
          />
        )}
      </div>
    </div>
  );
}
