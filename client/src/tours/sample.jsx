import { ContributionRow } from "../screens/profile/components/contributions/contribution-card";
import { FileStatus } from "../components/ui/file-status";
import { FileCard } from "../screens/browse/components/file-display";
import { ItemName } from "../screens/browse/components/item-name";
import { useState } from "react";
import { createPortal } from "react-dom";
import CourseCard from "../screens/dashboard/components/course-card";
import { getColors } from "../utils/colors";

function SampleDashboard() {
  const [expanded, toggle] = useState(false);
  return (
    <div className="dashboard">
      <div data-tour="courses">
        <h2>My Courses</h2>
        <div className="coursecard-container">
          <CourseCard
            code="CS201"
            name="Data Structures"
            color={getColors(0)}
          />
          <CourseCard
            code="MA201"
            name="Mathematics III"
            color={getColors(1)}
          />
        </div>
      </div>
      <button
        type="button"
        data-tour="previous"
        className="course-toggle subheading bold light"
        aria-expanded={expanded}
        onClick={() => toggle(!expanded)}
      >
        {expanded ? "HIDE" : "SHOW"} PREVIOUS COURSES
      </button>
      {expanded && <p>Semester 2 · Introduction to Computing</p>}
    </div>
  );
}

function SampleCourse({ page, readOnly, br, mobile }) {
  const files = page === "files";
  return (
    <>
      <div className="sample-toolbar">
        <h2>CS201 · Data Structures</h2>
        {mobile ? (
          <button type="button" data-tour="menu" aria-label="Menu">
            •••
          </button>
        ) : (
          <button type="button" data-tour="share">
            Share
          </button>
        )}
      </div>
      <div className="sample-toolbar">
        <strong data-tour="years">2026 ﹀</strong>
        {files && <span>Lecture Notes</span>}
        {!files && br && !mobile && (
          <>
            <button data-tour="new-year">New Year</button>
            <button data-tour="add-folder">Add Folder</button>
          </>
        )}
        {files && !mobile && (
          <button type="button" data-tour="zip">
            Download
          </button>
        )}
        {files && !mobile && !readOnly && (
          <button type="button" data-tour="contribute">
            {br ? "Add File" : "Contribute"}
          </button>
        )}
      </div>
      <div className="sample-items">
        {files
          ? ["Lecture notes.pdf", "Stacks and queues.pdf"].map((name, i) => (
              <FileCard
                key={name}
                canManage={br && !mobile}
                pending={br && i === 0}
                file={{
                  name,
                  size: 123000,
                  contributor: "Mira Das",
                  isVerified: true,
                }}
              />
            ))
          : ["Lecture Notes", "Past Papers"].map((name, i) => (
              <div key={name} className="browse-folder" data-tour="folder">
                <ItemName name={name} kind="folder" />
                <span className="file-count">{i + 2} files</span>
              </div>
            ))}
      </div>
    </>
  );
}

function SampleProfile({ mobile, brSection }) {
  const at = "2026-09-14T12:00:00+05:30";
  if (brSection)
    return (
      <>
        <h3>Pending contributions</h3>
        <ContributionRow target="contribution" at={at} courseCode="CS201">
          <div className="content">
            <strong className="file-link">Stacks and queues.pdf</strong>
            <p>By Mira Das</p>
          </div>
          <div className="br_btn" data-tour="review">
            <button type="button" className="ch-action success">
              Approve
            </button>
            <button type="button" className="ch-action danger">
              Delete
            </button>
          </div>
        </ContributionRow>
      </>
    );
  return (
    <div>
      <h2 data-tour="name">
        Mira Das{" "}
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="m15 5 4 4M3 21l5-1L21 7l-4-4L4 16Z" />
        </svg>
      </h2>
      <h3>Your Contributions</h3>
      <div data-tour="contribution">
        {["Stacks and queues.pdf", "Lecture notes.pdf"].map((name, i) => (
          <ContributionRow key={name} at={at} courseCode="CS201">
            <div className="content">
              <strong className="file-link">{name}</strong>
              <p>By Mira Das</p>
            </div>
            <FileStatus verified={i === 1} />
          </ContributionRow>
        ))}
      </div>
      <ContributionRow
        className="rejection"
        target="rejected"
        at={at}
        courseCode="CS201"
      >
        <div className="content">
          <div className="file-title">
            <strong>Week 1.pdf</strong>
            <span className="state-tag rejected">Rejected</span>
          </div>
          <p className="comment">
            Page 2 is missing. Please upload the complete file.
          </p>
        </div>
        {!mobile && (
          <button type="button" className="ch-action">
            Retry
          </button>
        )}
      </ContributionRow>
    </div>
  );
}
export default function Sample({ page, ...options }) {
  return createPortal(
    <div className={"tour-sample " + page}>
      <div className="sample-label">CourseHub · Sample screen</div>
      <div className="sample-content">
        {page === "dashboard" ? (
          <SampleDashboard />
        ) : page === "profile" ? (
          <SampleProfile {...options} />
        ) : (
          <SampleCourse page={page} {...options} />
        )}
      </div>
    </div>,
    document.body,
  );
}
