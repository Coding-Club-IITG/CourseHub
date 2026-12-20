import PageTour from "../../tours";
import { browsePath } from "../../router-utils/destination";
import "./styles.scss";
import Container from "../../components/container";
import { courseListsReady, normalizeCode } from "../../utils/user-courses";
import Dropdown from "../../components/ui/dropdown";
import Collapsible from "./components/collapsible";
import FolderInfo from "./components/folder-info";
import BrowseFolder from "./components/browse-folder";
import { useSelector, useDispatch, useStore } from "react-redux";
import NavBar from "../../components/nav-bar";
import { ActionDialog, Dialog } from "../../components/ui/dialog";
import Share from "../share";
import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
} from "react";
import {
  ChangeCurrentCourse,
  InvalidateCourses,
  RemoveYear,
  ChangeCurrentYearData,
  ChangeFolder,
  UpdateFolder,
  UpdateCourses,
} from "../../actions/file-browser-actions";
import { getColors } from "../../utils/colors";
import { AddNewCourseLocal } from "../../actions/user-actions";

import { useParams, useLocation, useNavigate } from "react-router-dom";

import { fetchFolder } from "../../api/folder";
import {
  getSubtreeFileCount,
  findFolderById,
  findYearIndexForFolder,
} from "../../utils/folder-utils";
import { toast } from "../../feedback";

import FileController from "./components/collapsible/components/file-controller";
import YearInfo from "./components/year-info";

import { findCachedCourse } from "../../utils/course-cache";
import { fetchCourseTree } from "../../utils/refresh-course";
import LoadError from "../../components/ui/load-error";
import SmallLoader from "../../components/small-loader";

const Contributions = lazy(() =>
  import("../contributions").catch(() => ({ default: UploadUnavailable })),
);

function UploadUnavailable({ onClose }) {
  return (
    <ActionDialog
      title="Couldn't load the uploader"
      description="Check your connection and reload the page to try again."
      confirm="Reload"
      onConfirm={() => window.location.reload()}
      onCancel={onClose}
    />
  );
}

const BrowseScreen = ({ isMobile }) => {
  const navigate = useNavigate();
  const store = useStore();
  const user = useSelector((state) => state.user);
  const storedFolder = useSelector((state) => state.fileBrowser.currentFolder);
  const storedCourse = useSelector((state) => state.fileBrowser.currentCourse);
  const currCourseCode = useSelector(
    (state) => state.fileBrowser.currentCourseCode,
  );
  const currYear = useSelector((state) => state.fileBrowser.currentYear);
  const allCourseData = useSelector((state) => state.fileBrowser.allCourseData);

  const { code, folderId } = useParams();

  const deletedRoutes = useRef(new Set());
  const onYearDeleted = (year) => {
    deletedRoutes.current.add(currCourseCode + "/" + year._id);
    if (currCourse[currYear]?._id === year._id && folderId)
      deletedRoutes.current.add(currCourseCode + "/" + folderId);
    dispatch(RemoveYear(currCourseCode, year._id));
  };
  const location = useLocation();
  const activeLocation = useRef(location);
  useLayoutEffect(() => {
    activeLocation.current = location;
  }, [location]);
  const [attempt, setAttempt] = useState(0);
  const [pendingFolder, setPendingFolder] = useState(null);
  const [courseLoad, setCourseLoad] = useState(null);
  const ready =
    code &&
    courseLoad?.code === code &&
    courseLoad.status === "ready" &&
    currCourseCode?.toUpperCase() === code.toUpperCase();
  const currCourse = ready ? storedCourse : null;
  const folderData = ready ? storedFolder : null;
  const [shareOpen, setShareOpen] = useState(false);
  const openShare = () => setShareOpen(true);
  const [showUpload, setShowUpload] = useState(false);
  const closeUpload = () => setShowUpload(false);
  const dispatch = useDispatch();

  useEffect(() => {
    if (code) {
      document.title = `${code.toUpperCase()} | CourseHub`;
    } else {
      document.title = "CourseHub";
    }

    return () => {
      document.title = "CourseHub";
    };
  }, [code]);

  // Show the cached course before the loading screen can flash
  useLayoutEffect(() => {
    if (!code) return;
    let active = true;
    const cached = findCachedCourse(allCourseData, code);
    const activate = (data) => {
      const years = data.children;
      const match = folderId ? findYearIndexForFolder(years, folderId) : -1;
      const index = match >= 0 ? match : years.length ? years.length - 1 : null;
      dispatch(AddNewCourseLocal(data));
      dispatch(ChangeCurrentCourse(years, code.toUpperCase()));
      dispatch(ChangeCurrentYearData(index, years[index]?.children || []));
      dispatch(
        ChangeFolder(
          folderId ? findFolderById(years, folderId) : years[index] || null,
        ),
      );
      setCourseLoad({ code, status: "ready" });
    };
    if (cached) activate(cached);
    else {
      setCourseLoad({ code, status: "loading" });
      dispatch(ChangeCurrentCourse(null, null));
      dispatch(ChangeFolder(null));
    }

    // Ignore late responses after navigation or a local edit
    const isStale = () => {
      if (!active) return true;
      const state = store.getState();
      return (
        state.user.user.sessionTag !== user.user.sessionTag ||
        (cached &&
          (activeLocation.current !== location ||
            findCachedCourse(state.fileBrowser.allCourseData, code) !== cached))
      );
    };
    if (!cached || location.state?.refreshCourse) {
      fetchCourseTree(code)
        .then((data) => {
          if (isStale()) return;
          if (!data) {
            dispatch(InvalidateCourses([code]));
            dispatch(ChangeCurrentCourse(null, null));
            dispatch(ChangeFolder(null));
            setCourseLoad({ code, status: "missing" });
            return;
          }
          dispatch(UpdateCourses(data));
          if (normalizeCode(data.code) !== normalizeCode(code)) {
            navigate(
              "/browse/" +
                encodeURIComponent(data.code) +
                (folderId ? "/" + folderId : ""),
              { replace: true },
            );
            return;
          }
          activate(data);
        })
        .catch(() => {
          if (isStale()) return;
          if (cached)
            toast.error("Couldn't refresh the course. Showing saved data.");
          else setCourseLoad({ code, status: "error" });
        });
    }
    return () => {
      active = false;
    };
    // Folder changes and cache updates shouldn't refetch the course
  }, [code, attempt]);

  useEffect(() => {
    if (
      ready &&
      folderId &&
      deletedRoutes.current.has(currCourseCode + "/" + folderId)
    ) {
      const next = currCourse[currYear];
      navigate(`/browse/${code}${next ? "/" + next._id : ""}`, {
        replace: true,
      });
      return;
    }
    if (
      !code ||
      !currCourse ||
      !Array.isArray(currCourse) ||
      currCourse.length === 0
    ) {
      return;
    }

    if (folderId) {
      if (folderData?._id === folderId && !folderData.hasMore) return;

      const matched = findFolderById(currCourse, folderId);
      if (matched && !matched.hasMore) {
        const matchedYearIndex = findYearIndexForFolder(
          currCourse,
          matched._id,
        );
        if (matchedYearIndex !== -1 && matchedYearIndex !== currYear) {
          dispatch(
            ChangeCurrentYearData(
              matchedYearIndex,
              currCourse[matchedYearIndex]?.children || [],
            ),
          );
        }
        dispatch(ChangeFolder(matched));
      } else {
        let active = true;
        setPendingFolder(folderId);
        fetchFolder(folderId, code)
          .then((freshFolder) => {
            if (!active) return;
            setPendingFolder(null);
            if (freshFolder && freshFolder._id) {
              const matchedYearIndex = findYearIndexForFolder(
                currCourse,
                freshFolder._id,
              );
              if (matchedYearIndex !== -1 && matchedYearIndex !== currYear) {
                dispatch(
                  ChangeCurrentYearData(
                    matchedYearIndex,
                    currCourse[matchedYearIndex]?.children || [],
                  ),
                );
              }
              dispatch(UpdateFolder(freshFolder, true));
            } else {
              toast.error("Folder not found!");
              navigate(`/browse/${code}`, { replace: true });
            }
          })
          .catch(() => {
            if (!active) return;
            setPendingFolder(null);
            toast.error("Folder not found!");
            navigate(`/browse/${code}`, { replace: true });
          });
        return () => {
          active = false;
        };
      }
    } else {
      const defaultYear =
        currCourse[
          currYear !== null && currYear !== undefined
            ? currYear
            : currCourse.length - 1
        ];
      if (defaultYear && folderData?._id !== defaultYear._id) {
        dispatch(ChangeFolder(defaultYear));
      }
    }
  }, [folderId, code, currCourse, currYear, folderData]);

  const HeaderText =
    folderData?.childType === "File"
      ? "Select a file..."
      : folderData?.childType === "Folder"
        ? "Select a folder..."
        : currCourse
          ? "No data available for this course"
          : "Select a course...";

  const allYears = currCourse || [];

  const noFolder =
    code && !ready ? (
      courseLoad?.code === code &&
      ["error", "missing"].includes(courseLoad.status) ? (
        <LoadError
          message={
            courseLoad.status === "missing"
              ? "Course not found."
              : "Couldn't load this course."
          }
          onRetry={() => setAttempt((v) => v + 1)}
        />
      ) : (
        <SmallLoader text="Loading course..." />
      )
    ) : (
      <div className="empty-message">{HeaderText}</div>
    );
  const selectYear = (index) => {
    const year = allYears[index];
    if (!year) return;
    dispatch(ChangeCurrentYearData(index, year.children || []));
    dispatch(ChangeFolder(year));
    navigate(browsePath(currCourseCode, year._id));
  };

  const loadingFolder =
    folderData?.hasMore ||
    (folderId && pendingFolder === folderId && folderData?._id !== folderId);

  const tourReady =
    ready &&
    courseListsReady(user.user) &&
    !loadingFolder &&
    (folderId
      ? folderData?._id === folderId
      : !allYears.length ||
        folderData?._id === allYears[currYear ?? allYears.length - 1]?._id);
  const tourPage = folderData?.childType === "File" ? "files" : "browse";
  const panel = (
    <>
      {ready && !loadingFolder && (
        <FolderInfo
          onShare={openShare}
          isMobileView={isMobile}
          isBR={user.user.isBR}
          path={folderData?.path}
          name={folderData?.name || currCourseCode}
          canDownload={folderData?.childType === "File"}
          contributionHandler={() => setShowUpload(true)}
          folderId={folderData?._id}
          courseCode={
            currCourseCode ||
            (folderData?.courses ? folderData.courses[0] : folderData?.course)
          }
        />
      )}
      <div className="files" data-tour-slot="items">
        {loadingFolder ? (
          <SmallLoader text="Loading folder..." />
        ) : !folderData ? (
          noFolder
        ) : folderData?.childType === "File" ? (
          <FileController files={folderData.children} isMobileView={isMobile} />
        ) : folderData?.children?.length === 0 ? (
          <div
            className="empty-folder"
            key={folderData?._id || "empty-folders"}
          >
            <p className="empty-message">No folders available.</p>
          </div>
        ) : (
          folderData?.children.map((folder) => (
            <BrowseFolder
              key={folder._id}
              name={folder.name}
              subject={
                currCourseCode ||
                (folder.courses ? folder.courses[0] : folder.course)
              }
              folderData={folder}
              parentFolder={folderData}
              isMobileView={isMobile}
            />
          ))
        )}
      </div>
    </>
  );
  return (
    <Container color={"light"} type={"fluid"}>
      <NavBar onShare={ready ? openShare : undefined} />
      {tourReady && (
        <PageTour
          key={location.key + tourPage}
          page={tourPage}
          course={currCourseCode}
          br={user.user.isBR}
          noYears={!allYears.length}
          empty={!folderData?.children?.length}
        />
      )}
      <CourseLayout
        isMobile={isMobile}
        user={user.user}
        localCourses={user.localCourses}
        code={code}
        currYear={ready ? currYear : null}
        allYears={allYears}
        selectYear={selectYear}
        onCourse={(value) => navigate(`/browse/${value}`)}
        yearPanel={
          ready && (
            <YearInfo
              key={currCourseCode}
              onDeleted={onYearDeleted}
              onSelect={selectYear}
              isBR={user.user.isBR}
              courseCode={currCourseCode}
              course={currCourse}
              currYear={currYear}
            />
          )
        }
      >
        {panel}
      </CourseLayout>
      {ready && shareOpen && (
        <Share
          key={folderData?._id || currCourseCode}
          courseCode={currCourseCode}
          folder={folderData}
          years={allYears}
          onClose={() => setShareOpen(false)}
        />
      )}
      {showUpload && (
        <Suspense
          fallback={
            <Dialog titleId="upload-loading" onClose={closeUpload}>
              <div id="upload-loading" role="status">
                <SmallLoader text="Loading uploader…" />
              </div>
            </Dialog>
          }
        >
          <Contributions isBR={user.user.isBR} onClose={closeUpload} />
        </Suspense>
      )}
    </Container>
  );
};

export default BrowseScreen;

export function CourseLayout({
  isMobile,
  user,
  localCourses,
  code,
  currYear,
  allYears,
  selectYear,
  onCourse,
  yearPanel,
  children: panel,
}) {
  const courses = [
    ...(user?.courses || []),
    ...(localCourses || []),
    ...(user?.readOnly || []),
    ...(user?.previousCourses?.flatMap((sem) => sem.courses) || []),
  ];
  const allCourses = Array.from(
    new Map(
      courses
        .filter((course) => course?.code)
        .map((course) => [normalizeCode(course.code), course]),
    ).values(),
  );
  return (
    <div className="controller">
      {isMobile ? (
        <>
          <div className="mobile-content">
            <div data-tour="years" className="mobile-dropdowns-compact">
              <div className="dropdown-group-compact">
                <Dropdown
                  label="Course"
                  value={normalizeCode(code) || ""}
                  onValueChange={onCourse}
                  options={allCourses.map((course) => ({
                    value: normalizeCode(course.code),
                    label: `${course.code}: ${course.name || course.code}`,
                  }))}
                />
              </div>
              <div className="dropdown-group-compact" data-tour-slot="year">
                <Dropdown
                  label="Year"
                  value={currYear?.toString() ?? ""}
                  onValueChange={(value) =>
                    Number(value) !== currYear && selectYear?.(Number(value))
                  }
                  disabled={!allYears.length}
                  options={allYears.map((year, idx) => {
                    const count = getSubtreeFileCount(year, user?.isBR);
                    const isYearEmpty = count === 0;
                    return {
                      value: idx.toString(),
                      shortLabel: year?.name,
                      label: `${year?.name || `Year ${idx + 1}`}${isYearEmpty ? " (Empty)" : ""}`,
                    };
                  })}
                />
              </div>
            </div>
            {panel}
          </div>
        </>
      ) : (
        <div className="left">
          <h4 className="heading">MY COURSES</h4>
          {user?.courses?.map((course, idx) => {
            return (
              <Collapsible
                color={getColors(idx)}
                key={`user-course-${idx}`}
                course={course}
                isReadOnly={false}
              />
            );
          })}
          {localCourses?.map((course, idx) => {
            return (
              <Collapsible
                color={course.color}
                key={`local-course-${idx}`}
                course={course}
              />
            );
          })}

          {user?.readOnly?.length > 0 && <h4 className="heading">OTHERS</h4>}

          {user?.readOnly?.map((course, idx) => (
            <Collapsible
              color={course.color}
              key={`readonly-${idx}`}
              course={course}
              isReadOnly={true}
            />
          ))}

          {user?.previousCourses?.length > 0 && (
            <h4 className="heading">PREVIOUS COURSES</h4>
          )}
          {user?.previousCourses?.map(({ semester, year, courses }) => (
            <details className="semester" key={`${year}-${semester}`}>
              <summary>
                Semester {semester} ({year})
              </summary>
              {courses.map((course, idx) => (
                <Collapsible
                  color={getColors(idx)}
                  key={course.code}
                  course={course}
                />
              ))}
            </details>
          ))}
        </div>
      )}
      {!isMobile && (
        <>
          <div className="middle">{panel}</div>
          <div className="right">{yearPanel}</div>
        </>
      )}
    </div>
  );
}
