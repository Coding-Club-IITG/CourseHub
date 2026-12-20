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
export default function Sample({ page, ...options }) {
  return createPortal(
    <div className={"tour-sample " + page}>
      <div className="sample-label">CourseHub · Sample screen</div>
      <div className="sample-content">
        {page === "dashboard" ? (
          <SampleDashboard />
        ) : (
          <SampleCourse page={page} {...options} />
        )}
      </div>
    </div>,
    document.body,
  );
}
