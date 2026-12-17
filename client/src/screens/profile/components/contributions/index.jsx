import Container from "../../../../components/container";
import Contribution_card from "./contribution-card";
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

const Contrisection = () => {
  const { isBR, courses, previousCourses } = useSelector(
    (state) => state.user.user,
  );
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = isBR
          ? await GetBrContribution([
              ...(courses || []),
              ...(previousCourses?.flatMap((sem) => sem.courses) || []),
            ])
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
            .map((file) => ({ entry, file })),
        );
        if (active) setResult({ isBR, items });
      } catch {
        if (active) setResult({ isBR, error: true });
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [isBR, courses, previousCourses, attempt]);
  const retry = () => {
    setResult(null);
    setAttempt((n) => n + 1);
  };
  const removeReviewed = (file) =>
    setResult((current) => ({
      ...current,
      items: current.items.filter((item) => item.file !== file),
    }));
  const isLoading = !result || result.isBR !== isBR;
  const isEmpty = !isLoading && result.items?.length === 0;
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
        <div className="sub_head">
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

        {isLoading ? (
          <Loader
            text={
              isBR
                ? "Loading pending contributions"
                : "Loading your contributions..."
            }
          />
        ) : result.error ? (
          <LoadError
            message={
              isBR
                ? "Couldn’t load pending contributions."
                : "Couldn’t load your contributions."
            }
            onRetry={retry}
          />
        ) : isEmpty ? (
          <div className="empty-contributions">
            <span aria-hidden="true">Nothing Here!</span>
            <img
              src={emptyContributions}
              alt={isBR ? "" : "No contributions yet"}
            />
          </div>
        ) : (
          result.items.map(({ entry, file }) => (
            <Contribution_card
              courseCode={entry.courseCode}
              uploadDate={entry.updatedAt}
              file={file}
              key={file._id}
              parentFolder={entry.parentFolder}
              onReviewed={() => removeReviewed(file)}
              isBR={isBR}
            />
          ))
        )}
      </div>
    </Container>
  );
};
export default Contrisection;
