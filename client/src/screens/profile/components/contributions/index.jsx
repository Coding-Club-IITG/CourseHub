import Loader from "../../../../../../ui/loader";
import PageTour from "../../../../tours";
import { ReviewPages } from "../../../../../../ui/review-pages";
import { useReviewPages } from "../../../../../../ui/use-review-pages";
import { RejectionCard, useRejections } from "./rejections";
import Container from "../../../../components/container";
import ContributionCard from "./contribution-card";
import "./styles.scss";
import {
  GetMyContributions,
  GetBrContribution,
} from "../../../../api/contribution";
import { useSelector } from "react-redux";
import LoadError from "../../../../components/ui/load-error";

import { useEffect, useState } from "react";
import emptyContributions from "./empty-contributions.svg";

export default function Contributions() {
  const { isBR, sessionTag } = useSelector((state) => state.user.user);
  return <ContributionList key={sessionTag} isBR={isBR} />;
}

function ContributionList({ isBR }) {
  const feedback = useRejections();
  const [loaded, setResult] = useState(null);
  const { headingRef, page } = useReviewPages(loaded);
  const cursor = page.cursor;
  const result =
    loaded?.cursor === cursor && loaded.isBR === isBR ? loaded : null;
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = isBR
          ? await GetBrContribution(cursor)
          : await GetMyContributions(cursor);
        const entries = isBR
          ? response.data?.unverifiedContributions
          : response.data;
        if (
          !Array.isArray(entries) ||
          entries.some((entry) => !Array.isArray(entry?.files))
        )
          throw new Error("Invalid contributions");
        const items = entries.flatMap((entry) =>
          entry.files
            .filter((file) => !isBR || !file.isVerified)
            .map((file) => ({
              at: entry.updatedAt,
              courseCode: entry.courseCode,
              file,
            })),
        );
        if (active)
          setResult({
            isBR,
            items,
            cursor,
            next: isBR
              ? response.data?.next
              : response.headers["x-next-cursor"],
          });
      } catch {
        if (active) setResult({ isBR, error: true, cursor });
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [isBR, attempt, cursor]);
  const retry = () => {
    setResult(null);
    setAttempt((n) => n + 1);
  };
  // Keep personal feedback out of the BR review queue
  const items = result?.items ?? [];
  const rows = isBR
    ? items
    : [...items, ...(cursor ? [] : feedback.rows)].sort(
        (a, b) => Date.parse(b.at) - Date.parse(a.at),
      );
  const isLoading = !result || (!isBR && feedback.loading && !items.length);
  const isEmpty =
    !isLoading && !result.error && !rows.length && (isBR || !feedback.failed);
  const rejection = (row) => (
    <RejectionCard key={row._id} row={row} onClear={feedback.clear} />
  );
  const heading = isBR
    ? isEmpty
      ? "No pending contributions"
      : "Pending Contributions"
    : "Your Contributions";
  const reviewHint = isEmpty
    ? "When someone contributes a file, it will appear here for verification."
    : "You can view a file by clicking on its name.";

  return (
    <Container color={"light"}>
      <div className="c_content" data-tour-slot="submissions">
        {result && !result.error && !feedback.loading && !feedback.failed && (
          <PageTour
            page="profile"
            br={isBR}
            empty={!items.length}
            rejected={!!feedback.rows.length}
          />
        )}
        {isBR && feedback.rows.length > 0 && (
          <>
            <div className="sub_head">
              <h2 className="page-label">Your Feedback</h2>
            </div>
            {feedback.rows.map(rejection)}
          </>
        )}
        <div className="sub_head" ref={headingRef} tabIndex={-1}>
          <h2 className="page-label">{heading}</h2>
          {!isLoading && !result.error && (isBR || isEmpty) && (
            <p className="contribution-hint">
              {isBR
                ? reviewHint
                : "On desktop, open a folder in one of your courses and select Contribute."}
            </p>
          )}
        </div>

        {feedback.failed && (
          <LoadError
            message="Couldn't load private feedback."
            onRetry={feedback.retry}
          />
        )}
        {isLoading && (
          <Loader
            text={
              isBR
                ? "Loading pending contributions…"
                : "Loading your contributions…"
            }
          />
        )}
        {result?.error && (
          <LoadError
            message={
              isBR
                ? "Couldn't load pending contributions."
                : "Couldn't load your contributions."
            }
            onRetry={retry}
          />
        )}
        {isEmpty && (
          <div className="empty-contributions">
            <span aria-hidden="true">Nothing Here!</span>
            <img
              src={emptyContributions}
              alt={isBR ? "" : "No contributions yet"}
            />
          </div>
        )}
        {rows.map((row) => {
          const { file } = row;
          return file ? (
            <ContributionCard
              courseCode={row.courseCode}
              uploadDate={row.at}
              file={file}
              key={file._id}
              onReviewed={retry}
              isBR={isBR}
            />
          ) : (
            rejection(row)
          );
        })}
        {!isLoading && !result.error && (
          <ReviewPages
            page={page}
            next={result.next}
            label={isBR ? "Review pages" : "Contribution pages"}
          />
        )}
      </div>
    </Container>
  );
}
