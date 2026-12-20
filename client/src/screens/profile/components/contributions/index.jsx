import PageTour from "../../../../tours";
import { ReviewPages } from "../../../../../../ui/review-pages";
import { useReviewPages } from "../../../../../../ui/use-review-pages";
import { RejectionCard, useRejections } from "./rejections";
import Container from "../../../../components/container";
import ContributionCard from "./contribution-card";
import "./styles.scss";
import SubHeading from "../../../../components/subheading";
import {
  GetMyContributions,
  GetBrContribution,
} from "../../../../api/contribution";
import { useSelector } from "react-redux";
import LoadError from "../../../../components/ui/load-error";
import Loader from "../../../../components/loader";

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
  const cursor = isBR ? page.cursor : null;
  const result =
    loaded?.cursor === cursor && loaded.isBR === isBR ? loaded : null;
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = isBR
          ? await GetBrContribution(cursor)
          : await GetMyContributions();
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
            next: response.data?.next,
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
    : [...items, ...feedback.rows].sort(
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
      ? "NO PENDING CONTRIBUTIONS"
      : "PENDING CONTRIBUTIONS"
    : "YOUR CONTRIBUTIONS";
  const reviewHint = isEmpty
    ? "When someone contributes a file, it will appear here for verification."
    : "You can view a file by clicking on its name.";

  return (
    <Container color={"light"}>
      <div className="c_content">
        {!isBR &&
          result &&
          !result.error &&
          !feedback.loading &&
          !feedback.failed && (
            <PageTour
              page="profile"
              empty={!items.length}
              rejected={!!feedback.rows.length}
            />
          )}
        {isBR && feedback.rows.length > 0 && (
          <>
            <div className="sub_head">
              <SubHeading
                text="YOUR FEEDBACK"
                type="bold"
                color="black"
                algn="center"
              />
            </div>
            {feedback.rows.map(rejection)}
          </>
        )}
        <div className="sub_head" ref={headingRef} tabIndex={-1}>
          <SubHeading
            text={heading}
            type={"bold"}
            color={"black"}
            algn={"center"}
          />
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
                ? "Loading pending contributions"
                : "Loading your contributions..."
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
        {isBR && !isLoading && !result.error && (
          <ReviewPages page={page} next={result.next} />
        )}
      </div>
    </Container>
  );
}
