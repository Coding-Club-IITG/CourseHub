import { useEffect, useMemo, useRef, useState } from "react";

import { createPortal } from "react-dom";

import { examDay, timeZone } from "../../../../utils/exam-schedule";

import { getColors } from "../../../../utils/colors";

import "./styles.scss";

const getExamDateParts = (dateString) => {
  if (!dateString) return { weekday: "", day: "", month: "" };

  const [year, month, day] = dateString.split("-").map(Number);

  const date = new Date(Date.UTC(year, month - 1, day));

  if (Number.isNaN(date.getTime())) {
    return {
      weekday: "",
      day: dateString,
      month: "",
    };
  }

  return {
    weekday: date.toLocaleDateString("en-GB", { timeZone, weekday: "short" }),
    day: date.toLocaleDateString("en-GB", { timeZone, day: "numeric" }),
    month: date.toLocaleDateString("en-GB", { timeZone, month: "short" }),
  };
};

const formatDateRange = (exams) => {
  if (!exams.length) return "No dates yet";

  const firstDate = new Date(exams[0].timestamp);
  const lastDate = new Date(exams[exams.length - 1].timestamp);

  const formatOptions = { timeZone, day: "numeric", month: "short" };

  if (examDay(firstDate) === examDay(lastDate)) {
    return firstDate.toLocaleDateString("en-GB", formatOptions);
  }

  const firstDay = firstDate.toLocaleDateString("en-GB", {
    timeZone,
    day: "numeric",
  });

  const lastDay = lastDate.toLocaleDateString("en-GB", {
    timeZone,
    day: "numeric",
  });

  const firstMonth = firstDate.toLocaleDateString("en-GB", {
    timeZone,
    month: "short",
  });

  const lastMonth = lastDate.toLocaleDateString("en-GB", {
    timeZone,
    month: "short",
  });

  return firstMonth === lastMonth
    ? `${firstDay}–${lastDay} ${lastMonth}`
    : `${firstDay} ${firstMonth} – ${lastDay} ${lastMonth}`;
};

const formatTwentyFourHourTime = (timeString) => {
  const [hoursString, minutes = "00"] = timeString.trim().split(":");

  const hours = Number(hoursString);
  const parsedMinutes = Number(minutes);

  if (Number.isNaN(hours) || Number.isNaN(parsedMinutes)) {
    return timeString;
  }

  return `${String(hours).padStart(2, "0")}:${String(parsedMinutes).padStart(2, "0")}`;
};

const formatExamTime = (timeRange) => {
  if (!timeRange || !timeRange.includes("-")) {
    return timeRange || "Time TBA";
  }

  const [startTime, endTime] = timeRange.split("-");

  return `${formatTwentyFourHourTime(startTime)} – ${formatTwentyFourHourTime(endTime)}`;
};

const getExamDuration = (timeRange) => {
  if (!timeRange || !timeRange.includes("-")) return "";

  const toMinutes = (timeString) => {
    const [hours, minutes = "0"] = timeString.trim().split(":").map(Number);

    return Number.isNaN(hours) || Number.isNaN(minutes)
      ? null
      : hours * 60 + minutes;
  };

  const [startTime, endTime] = timeRange.split("-");

  const startMinutes = toMinutes(startTime);
  const endMinutes = toMinutes(endTime);

  if (
    startMinutes === null ||
    endMinutes === null ||
    endMinutes <= startMinutes
  ) {
    return "";
  }

  const duration = endMinutes - startMinutes;

  const hours = Math.floor(duration / 60);
  const minutes = duration % 60;

  if (!minutes) {
    return `${hours} hr${hours === 1 ? "" : "s"}`;
  }

  if (!hours) {
    return `${minutes} min`;
  }

  return `${hours} hr ${minutes} min`;
};

const getPreparationNote = (exam, nextExam) => {
  if (!nextExam) return null;

  const currentDate = Date.parse(exam.date),
    nextDate = Date.parse(nextExam.date);
  const daysBetween = Math.round(
    (nextDate - currentDate) / (1000 * 60 * 60 * 24),
  );

  if (daysBetween === 0) {
    return "Same day";
  }

  if (daysBetween === 1) {
    return "Back-to-back days";
  }

  const preparationDays = daysBetween - 1;

  if (preparationDays === 1) {
    return "1 day to prepare";
  }

  return `${preparationDays} days to prepare`;
};

function ScheduleIcon({ path }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d={path} />
    </svg>
  );
}

const ExamSchedulePanel = ({ midSemDays, schedule: examsByTab }) => {
  const triggerRef = useRef(null);
  const closeButtonRef = useRef(null);

  const [isOpen, setIsOpen] = useState(false);

  const [activeTab, setActiveTab] = useState(
    examsByTab.midSem.length && (midSemDays >= 0 || !examsByTab.endSem.length)
      ? "midSem"
      : "endSem",
  );

  // Exams for the tab that is currently open.
  const scheduledExams = examsByTab[activeTab];

  // The single next upcoming exam across both schedules, so "Next" shows only once.
  const nextExam = useMemo(() => {
    const now = Date.now();

    return [...examsByTab.midSem, ...examsByTab.endSem]
      .filter((exam) => exam.timestamp > now)
      .sort((a, b) => a.timestamp - b.timestamp)[0];
  }, [examsByTab]);

  // Today's date, shown on the header tile.
  const today = new Date();

  const headerDate = {
    month: today.toLocaleDateString("en-GB", { timeZone, month: "short" }),
    day: today.toLocaleDateString("en-GB", { timeZone, day: "numeric" }),
  };

  // Auto-pick the tab once when the schedule first loads, so later user
  // updates (e.g. adding a course) don't override the user's own choice.
  const hasAutoSelectedTab = useRef(false);

  useEffect(() => {
    const midSemExams = examsByTab.midSem;

    if (hasAutoSelectedTab.current || midSemExams.length === 0) {
      return;
    }

    hasAutoSelectedTab.current = true;

    const lastMidSemExam = midSemExams[midSemExams.length - 1];

    if (examDay() > lastMidSemExam.date) {
      setActiveTab("endSem");
    } else {
      setActiveTab("midSem");
    }
  }, [examsByTab]);

  const closePanel = () => {
    setIsOpen(false);

    window.setTimeout(() => triggerRef.current?.focus(), 0);
  };

  useEffect(() => {
    if (!isOpen) return undefined;

    const previousOverflow = document.body.style.overflow;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        closePanel();
      }
    };

    document.body.style.overflow = "hidden";

    document.addEventListener("keydown", handleKeyDown);

    closeButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;

      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleOverlayClick = (event) => {
    if (event.target === event.currentTarget) {
      closePanel();
    }
  };

  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <>
      {/* Outer button = fixed hit area (never transformed). Inner tag = the visual that moves. */}
      <button
        ref={triggerRef}
        className="exam-schedule-bookmark"
        type="button"
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <span className="exam-schedule-bookmark__tag">Exams</span>
      </button>

      {isOpen && (
        <div className="exam-schedule-overlay" onClick={handleOverlayClick}>
          <aside
            className="exam-schedule-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="exam-schedule-panel-title"
          >
            <header className="exam-schedule-panel__header">
              <span
                className="exam-schedule-panel__header-icon"
                aria-hidden="true"
              >
                <small>{headerDate.month}</small>

                <strong>{headerDate.day}</strong>
              </span>

              <h2 id="exam-schedule-panel-title">Exam Schedule</h2>

              <button
                ref={closeButtonRef}
                className="exam-schedule-panel__close"
                type="button"
                onClick={closePanel}
                aria-label="Close exam schedule"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </header>

            <div
              className="exam-schedule-panel__tabs"
              role="tablist"
              aria-label="Exam type"
            >
              {["midSem", "endSem"].map((tab) => {
                const isActive = activeTab === tab;

                const tabExams = examsByTab[tab];

                const tabLabel = tab === "midSem" ? "Midsem" : "Endsem";

                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={isActive ? "is-active" : ""}
                    onClick={() => setActiveTab(tab)}
                  >
                    <span>
                      {tabLabel} · {tabExams.length}
                    </span>

                    <small>{formatDateRange(tabExams)}</small>
                  </button>
                );
              })}
            </div>

            <div className="exam-schedule-panel__content" role="tabpanel">
              {examsByTab.missing[activeTab].length > 0 && (
                <p className="exam-schedule-panel__empty">
                  No confirmed time for{" "}
                  {examsByTab.missing[activeTab].join(", ")}.
                </p>
              )}
              {scheduledExams.length > 0 ? (
                <ul className="exam-schedule-panel__list">
                  {scheduledExams.map((exam, index) => {
                    const date = getExamDateParts(exam.date);

                    const duration = getExamDuration(exam.time);

                    const isNext =
                      exam.code === nextExam?.code &&
                      exam.timestamp === nextExam?.timestamp;

                    const preparationNote = getPreparationNote(
                      exam,
                      scheduledExams[index + 1],
                    );

                    return (
                      <li key={`${activeTab}-${exam.code}`}>
                        <article
                          style={{ "--course": getColors(exam.courseIndex) }}
                          className={`exam-schedule-panel__exam-card ${
                            isNext ? "is-next" : ""
                          }`}
                        >
                          <time
                            className="exam-schedule-panel__date-tile"
                            dateTime={exam.date}
                          >
                            <span>{date.weekday}</span>

                            <strong>{date.day}</strong>

                            <small>{date.month}</small>
                          </time>

                          <div className="exam-schedule-panel__exam-details">
                            <div className="exam-schedule-panel__course-meta">
                              <span className="course-code">{exam.code}</span>

                              <span>Slot {exam.slot}</span>
                              {isNext && (
                                <span className="exam-schedule-panel__next">
                                  Next
                                </span>
                              )}
                            </div>

                            <p className="exam-schedule-panel__course-name">
                              {exam.name || exam.code}
                            </p>

                            <p className="exam-schedule-panel__time">
                              <ScheduleIcon path="M12 7v5l3 2" />

                              {formatExamTime(exam.time)}

                              {duration && <span> · {duration}</span>}
                            </p>
                          </div>
                        </article>

                        {preparationNote && (
                          <p className="exam-schedule-panel__preparation-note">
                            {preparationNote}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="exam-schedule-panel__empty">
                  No {activeTab === "midSem" ? "Midsem" : "Endsem"} data found.
                </p>
              )}
            </div>

            <footer className="exam-schedule-panel__footer">
              <p>
                <ScheduleIcon path="M12 11v5m0-9v.1" />
                Remember to take your institute ID card to the exam hall.
              </p>
            </footer>
          </aside>
        </div>
      )}
    </>,
    document.body,
  );
};

export default ExamSchedulePanel;
