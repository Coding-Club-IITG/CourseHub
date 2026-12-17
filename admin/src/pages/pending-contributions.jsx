import { useState, useEffect } from "react";
import { fetchAllPendingContributions } from "@/apis/courses";
import { Link } from "react-router-dom";
import { PageHeading, EmptyState } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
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
  return (
    <div className="admin-page">
      <PageHeading
        title="Pending approvals"
        count={result?.pending?.length}
        description={
          pending.length
            ? "Review each submission before publishing its pending files."
            : null
        }
      />
      {loading ? (
        <p role="status">Loading pending approvals…</p>
      ) : loadError ? (
        <ListError title="Couldn’t load pending approvals" onRetry={retry} />
      ) : pending.length === 0 ? (
        <EmptyState title="All caught up">
          <p className="text-muted-foreground">
            New submissions will appear here when they need review.
          </p>
          <Button asChild variant="outline">
            <Link to="/admin/courses">Browse courses</Link>
          </Button>
        </EmptyState>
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
  );
}
