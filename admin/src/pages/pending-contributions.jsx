import Loader from "../../../ui/loader";
import { ReviewPages } from "../../../ui/review-pages";
import { useReviewPages } from "../../../ui/use-review-pages";
import { useState, useEffect } from "react";
import { fetchPendingContributions } from "@/apis/courses";
import { Link } from "react-router-dom";
import { PageHeading, EmptyState } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { ListError } from "@/components/ui/list-error";
import ContributionReviews from "@/components/contribution-reviews";

export default function PendingApprovals() {
  const [loaded, setResult] = useState(null);
  const { headingRef, page } = useReviewPages(loaded);
  const { cursor } = page;
  const [revision, setRevision] = useState(0);
  const retry = () => {
    setResult(null);
    setRevision((v) => v + 1);
  };
  useEffect(() => {
    let active = true;
    fetchPendingContributions(cursor)
      .then((response) => {
        if (!Array.isArray(response?.pending))
          throw new Error("Invalid pending list");
        if (active)
          setResult({ cursor, pending: response.pending, next: response.next });
      })
      .catch(() => {
        if (active) setResult({ cursor, error: true });
      });
    return () => {
      active = false;
    };
  }, [revision, cursor]);
  const result = loaded?.cursor === cursor ? loaded : null;
  const pending = result?.pending ?? [];
  const loading = !result;
  const loadError = result?.error;
  return (
    <div className="admin-page">
      <div
        ref={headingRef}
        tabIndex={-1}
        className="scroll-mt-20 md:scroll-mt-24"
      >
        <PageHeading
          title="Pending approvals"
          count={result?.pending?.length}
          description={
            pending.length
              ? "Review the files shown on this page before publishing."
              : null
          }
        />
      </div>
      {loading ? (
        <Loader text="Loading pending approvals…" />
      ) : loadError ? (
        <ListError title="Couldn't load pending approvals" onRetry={retry} />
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
        <ContributionReviews contributions={pending} onReviewed={retry} />
      )}
      {result && !result.error && (
        <ReviewPages page={page} next={result.next} />
      )}
    </div>
  );
}
