import PageTour from "../../tours";
import { daysUntil, examDay, nextDayDelay } from "../../utils/exam-schedule";
import "./styles.scss";
import Container from "../../components/container";
import ExamCard from "./components/exam-card";
import Heading from "../../components/heading";
import Space from "../../components/space";
import NavBar from "../../components/nav-bar";
import SubHeading from "../../components/subheading";
import CourseCard from "./components/course-card";
import ContributionBanner from "./components/contribution-banner";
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
  UpdateReadOnlyCourses,
} from "../../actions/user-actions";
import AddCourseModal from "./components/add-course-modal";
import { normalizeCode } from "../../utils/user-courses";
import { AddNewCourseAPI, GetExamDates, getUser } from "../../api/user";
import { toast } from "../../feedback";

const Dashboard = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((state) => state.user);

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
  const [openSemesters, setOpenSemesters] = useState({});

  const toggleSemester = (semIndex) => {
    setOpenSemesters((prev) => ({
      ...prev,
      [semIndex]: !prev[semIndex],
    }));
  };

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
    toast.success(`Course ${removedCode.toUpperCase()} removed`);
  };

  useEffect(() => {
    dispatch(ClearLocalCourses());
  }, [dispatch]);

  useEffect(() => {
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
  }, [user.user?.courses, today]);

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
    <div className="App dashboard">
      <div>
        <NavBar />
        {examInfo !== undefined &&
          !user.user.refresh?.current &&
          !user.user.refresh?.history && (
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
        <Container color={"dark"}>
          <Space amount={20} />
          <div className="split">
            <div className="welcome-container">
              <Heading text={"Welcome,"} type={""} color={"light"} />
              <Heading
                text={formatName(user?.user?.name)}
                type={"bold"}
                color={"light"}
              />
              <SubHeading
                text={formatBranch(user?.user?.degree, user?.user?.department)}
                color={"light"}
              />
            </div>

            <div className="exam-card-container">
              {midSem > 0 && <ExamCard days={midSem} name="Mid-Sem Exam" />}
              {endSem > 0 && <ExamCard days={endSem} name="End-Sem Exam" />}
            </div>
          </div>
          <Space amount={50} />
          <SubHeading text={"MY COURSES"} color={"light"} type={"bold"} />
          <Space amount={20} />
          <div className="coursecard-container" data-tour="courses">
            {!user.user.courses.length && (
              <p className="courses-empty">
                No courses for this semester. Add a course below to browse its
                materials.
              </p>
            )}
            {user.user.courses.map((course, index) => (
              <CourseCard
                key={course.name}
                code={course?.code?.toUpperCase()}
                name={course.name}
                color={getColors(index)}
                setClicked={() => handleClick(course.code)}
                isReadOnly={false}
              />
            ))}
          </div>
          <Space amount={50} />

          <SubHeading text={"OTHERS"} color={"light"} type={"bold"} />
          <Space amount={20} />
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

          <Space amount={50} />

          {user.user.previousCourses?.length > 0 && (
            <>
              <button
                type="button"
                className="course-toggle subheading bold light"
                data-tour="previous"
                aria-expanded={showPrevious}
                onClick={() => setShowPrevious(!showPrevious)}
              >
                {showPrevious ? "HIDE" : "SHOW"} PREVIOUS COURSES
              </button>
              {showPrevious && (
                <div className="previous-courses-wrapper">
                  {user.user.previousCourses.map((semesterGroup, semIndex) => (
                    <div key={semIndex} style={{ marginLeft: "20px" }}>
                      <Space amount={20} />
                      <button
                        type="button"
                        className="course-toggle subheading bold light"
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
                                key={course.name}
                                code={course?.code?.toUpperCase()}
                                name={course.name}
                                color={getColors(index)}
                                setClicked={() => handleClick(course.code)}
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
          )}
          <Space amount={50} />
        </Container>
        <ContributionBanner />
      </div>
      <div>
        <Footer />
      </div>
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
