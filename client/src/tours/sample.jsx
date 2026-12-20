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

export default function Sample({ page }) {
  return createPortal(
    <div className={"tour-sample " + page}>
      <div className="sample-label">CourseHub · Sample screen</div>
      <div className="sample-content">
        {page === "dashboard" && <SampleDashboard />}
      </div>
    </div>,
    document.body,
  );
}
