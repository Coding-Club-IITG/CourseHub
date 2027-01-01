import Loader from "../../../../ui/loader";
import LoadError from "../../components/ui/load-error";
import PageTour from "../../tours";
import { daysUntil, examDay, nextDayDelay } from "../../utils/exam-schedule";
import "./styles.scss";
import Container from "../../components/container";
import ExamCard from "./components/exam-card";
import PageContent from "../../components/page-content";
import PageHeader from "../../components/page-header";
import Space from "../../components/space";
import NavBar from "../../components/nav-bar";
import CourseCard from "./components/course-card";
import ContributionBanner from "./components/contribution-banner";
import Favourites from "../../favourites/section";
import Footer from "../../components/footer";
import ExamSchedulePanel from "./components/exam-schedule-panel";

import {
  ChangeCurrentCourse,
  ResetFileBrowserState,
} from "../../actions/file-browser-actions";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";

import formatName from "../../utils/format-name";
import formatBranch from "../../utils/format-branch";
import { useEffect, useState } from "react";
import { getColors } from "../../utils/colors";
import {
  ClearLocalCourses,
  refreshCourses,
  UpdateReadOnlyCourses,
} from "../../actions/user-actions";
import AddCourseModal from "./components/add-course-modal";
import { courseListsReady, normalizeCode } from "../../utils/user-courses";
import { AddNewCourseAPI, GetExamDates, getUser } from "../../api/user";
import { toast } from "../../feedback";

const Dashboard = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((state) => state.user);

  const current = user.user.refresh?.current;
  const listStatus = (list, label) => {
    const status = user.user.refresh?.[list];
    if (!status) return null;
    const stale = list === "history" && user.user.previousCourses?.length > 0;
    return (
      <div className="course-refresh">
        {status === "failed" ? (
          <LoadError
            message={`Couldn't refresh ${label}.${stale ? " Showing your saved list." : ""}`}
            onRetry={() =>
              refreshCourses(dispatch, user.user, { [list]: true })
            }
          />
        ) : (
          <Loader text={`Refreshing ${label}…`} />
        )}
      </div>
    );
  };

  const [examInfo, setExamInfo] = useState(undefined);
  const [today, setToday] = useState(examDay);
  const { dates, schedule } = examInfo ?? {};
  const midSem = daysUntil(dates?.midSem, today),
    endSem = daysUntil(dates?.endSem, today);
  useEffect(() => {
    const refresh = () => setToday(examDay());
    const timer = setTimeout(refresh, nextDayDelay() + 5);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [today]);
  const { state } = useLocation();
  const practice = state?.practice === performance.timeOrigin;
  const [catalogQuery, setCatalogQuery] = useState(null);
  useEffect(() => {
    if (typeof state?.catalogQuery === "string") {
      setCatalogQuery(state.catalogQuery);
      navigate("/dashboard", { replace: true, state: null });
    }
  }, [state, navigate]);
  const handleAddCourse = async ({ code, name }) => {
    const { data } = await AddNewCourseAPI(code, name);
    const courses = data?.readOnly ?? (await getUser()).data?.readOnly;
    if (
      !courses?.some(
        (course) => normalizeCode(course.code) === normalizeCode(code),
      )
    )
      throw new Error("Course missing from response");
    dispatch(UpdateReadOnlyCourses(courses));
    setCatalogQuery(null);
    toast.success(`Course ${code.toUpperCase()} added to Others!`);
  };
  const handleCourseRemoved = (removedCode) => {
    if (!removedCode) return;
    const normalizedRemoved = removedCode.replace(/\s+/g, "").toLowerCase();
    const updatedReadOnly = (user.user?.readOnly || []).filter(
      (c) => c.code?.replace(/\s+/g, "").toLowerCase() !== normalizedRemoved,
    );
    dispatch(UpdateReadOnlyCourses(updatedReadOnly));
    toast.success(`${removedCode.toUpperCase()} removed from Others.`);
  };

  useEffect(() => {
    dispatch(ClearLocalCourses());
  }, [dispatch]);

  useEffect(() => {
    if (current === true) return;
    let active = true;
    async function run() {
      try {
        const { data } = await GetExamDates();
        if (!active) return;
        setExamInfo(data);
      } catch {
        if (active) setExamInfo(null);
      }
    }
    run();
    return () => {
      active = false;
    };
  }, [user.user?.courses, today, current]);

  const handleClick = (code) => {
    let Code = code.replaceAll(" ", "");
    dispatch(ChangeCurrentCourse(null, Code.toUpperCase()));
    navigate(`/browse/${Code.toUpperCase()}`);
  };

  useEffect(() => {
    dispatch(ResetFileBrowserState());
  }, []);

  const [showPrevious, setShowPrevious] = useState(false);

  return (
    <div className="main-wrapper dashboard">
      <div>
        <NavBar />
        {examInfo !== undefined && courseListsReady(user.user) && (
          <PageTour
            page="dashboard"
            replay={
              practice
                ? () =>
                    navigate("/help", {
                      replace: true,
                      state: { fromPractice: true },
                    })
                : undefined
            }
            previous={!!user.user.previousCourses?.length}
            restorePrevious={setShowPrevious}
            empty={!user.user.courses.length}
            exams={!!schedule}
          />
        )}
        <PageContent>
          <PageHeader
            className="dashboard-header"
            aside={
              (midSem > 0 || endSem > 0) && (
                <div className="exam-card-container">
                  {midSem > 0 && <ExamCard days={midSem} name="Mid-Sem Exam" />}
                  {endSem > 0 && <ExamCard days={endSem} name="End-Sem Exam" />}
                </div>
              )
            }
          >
            <h1>
              <span>Welcome,</span> {formatName(user.user.name)}
            </h1>
            <p>{formatBranch(user.user.degree, user.user.department)}</p>
          </PageHeader>
          <Container color="dark">
            <h2 className="section-title">My Courses</h2>
            <div className="coursecard-container" data-tour="courses">
              {listStatus("current", "current courses")}
              {!current && !user.user.courses.length && (
                <p className="courses-empty">
                  {user.user.hasRegistrationRoster
                    ? "No courses are listed for you this semester. Recent changes may take a few days to appear."
                    : "This semester’s course lists aren’t available yet. Use Add Course below to browse materials."}
                </p>
              )}
              {user.user.courses.map((course, index) => (
                <CourseCard
                  key={course.code}
                  code={course?.code?.toUpperCase()}
                  name={course.name}
                  color={getColors(index)}
                  setClicked={() => handleClick(course.code)}
                  isReadOnly={false}
                />
              ))}
            </div>
            <h2 className="section-title">Others</h2>
            <div className="coursecard-container">
              {(user.user?.readOnly || []).map((course, index) => (
                <CourseCard
                  key={course.code || course.name}
                  code={course?.code?.toUpperCase()}
                  name={course.name}
                  color={getColors(index)}
                  setClicked={() => handleClick(course.code)}
                  isReadOnly={true}
                  onCourseRemoved={handleCourseRemoved}
                />
              ))}

              <CourseCard type="ADD" setClicked={() => setCatalogQuery("")} />
            </div>

            {listStatus("history", "previous courses")}
            {!user.user.previousCourses?.length && (
              <div data-tour-slot="previous" />
            )}
            {user.user.previousCourses?.length > 0 && (
              <PreviousCourses
                groups={user.user.previousCourses}
                open={showPrevious}
                setOpen={setShowPrevious}
                onSelect={handleClick}
              />
            )}
          </Container>
          {!practice && <Favourites />}
          <ContributionBanner />
        </PageContent>
      </div>
      <Footer />
      {catalogQuery !== null && (
        <AddCourseModal
          initialQuery={catalogQuery}
          handleAddCourse={handleAddCourse}
          onCancel={() => setCatalogQuery(null)}
        />
      )}
      {schedule && (
        <ExamSchedulePanel
          key={schedule.version}
          schedule={schedule}
          midSemDays={midSem}
        />
      )}
    </div>
  );
};

export default Dashboard;

export function PreviousCourses({ groups, open, setOpen, onSelect }) {
  const [openSemesters, setOpenSemesters] = useState({});

  const toggleSemester = (semIndex) => {
    setOpenSemesters((prev) => ({
      ...prev,
      [semIndex]: !prev[semIndex],
    }));
  };

  return (
    <>
      <button
        type="button"
        className="course-toggle"
        data-tour="previous"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? "Hide" : "Show"} Previous Courses
      </button>
      {open && (
        <div className="previous-courses-wrapper">
          {groups.map((semesterGroup, semIndex) => (
            <div key={semIndex} style={{ marginLeft: "20px" }}>
              <Space amount={20} />
              <button
                type="button"
                className="course-toggle"
                aria-expanded={!!openSemesters[semIndex]}
                onClick={() => toggleSemester(semIndex)}
              >
                Semester {semesterGroup.semester} ({semesterGroup.year})
              </button>
              {openSemesters[semIndex] && (
                <div className="previous-courses-wrapper">
                  <Space amount={20} />
                  <div className="coursecard-container">
                    {semesterGroup.courses.map((course, index) => (
                      <CourseCard
                        key={course.code}
                        code={course?.code?.toUpperCase()}
                        name={course.name}
                        color={getColors(index)}
                        setClicked={onSelect && (() => onSelect(course.code))}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
