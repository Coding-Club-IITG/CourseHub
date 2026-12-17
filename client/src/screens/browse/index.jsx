import "./styles.scss";
import Container from "../../components/container";
import Dropdown from "../../components/ui/dropdown";
import Collapsible from "./components/collapsible";
import FolderInfo from "./components/folder-info";
import BrowseFolder from "./components/browse-folder";
import { useSelector, useDispatch } from "react-redux";
import NavBarBrowseScreen from "./components/nav-bar";
import Contributions from "../contributions";
import Share from "../share";
import { useEffect, useState, useRef } from "react";
import {
  ChangeCurrentCourse,
  RemoveYear,
  ChangeCurrentYearData,
  ChangeFolder,
  LoadCourses,
  UpdateCourses,
  PopFolderHistory,
  ClearFolderHistory,
} from "../../actions/file-browser-actions";
import { getColors } from "../../utils/colors";
import {
  AddNewCourseLocal,
  LoginUser,
  LogoutUser,
} from "../../actions/user-actions";
import { getUser } from "../../api/user";
import { useParams, useLocation } from "react-router-dom";

import { fetchFolder } from "../../api/folder";
import {
  getSubtreeFileCount,
  findFolderById,
  findYearIndexForFolder,
} from "../../utils/folder-utils";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import FileController from "./components/collapsible/components/file-controller";
import YearInfo from "./components/year-info";

import { findCachedCourse } from "../../utils/course-cache";
import { readAllCoursesCache } from "../../utils/frontend-cache";
import { fetchCourseTree } from "../../utils/refresh-course";
import LoadError from "../../components/ui/load-error";
import SmallLoader from "../../components/small-loader";

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);
  return isMobile;
}

const BrowseScreen = () => {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const user = useSelector((state) => state.user);
  const storedFolder = useSelector((state) => state.fileBrowser.currentFolder);
  const folderHistory = useSelector((state) => state.fileBrowser.folderHistory);
  const refreshKey = useSelector((state) => state.fileBrowser.refreshKey);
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
  useEffect(() => {
    activeLocation.current = location;
  }, [location]);
  const [attempt, setAttempt] = useState(0);
  const [courseLoad, setCourseLoad] = useState(null);
  const ready =
    code &&
    courseLoad?.code === code &&
    courseLoad.status === "ready" &&
    currCourseCode?.toUpperCase() === code.toUpperCase();
  const currCourse = ready ? storedCourse : null;
  const folderData = ready ? storedFolder : null;
  const sortFile = (a, b) => {
    if (a?.name > b?.name) return 1;
    else if (a?.name < b?.name) return -1;
    else return 1;
  };

  if (folderData?.childType == "File" && folderData?.children?.length > 1)
    folderData?.children.sort(sortFile); //sorting current folder files by name

  const contributionHandler = () => {
    const collection = document.getElementsByClassName("contri");
    const contributionSection = collection[0];
    contributionSection.classList.add("show");
  };
  const dispatch = useDispatch();
  const [loading, setLoading] = useState(true);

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

  useEffect(() => {
    const cleaned = readAllCoursesCache();
    if (cleaned.length > 0) {
      dispatch(LoadCourses(cleaned));
    }
  }, []);

  useEffect(() => {
    async function getAuth() {
      try {
        const { data } = await getUser();
        if (!data) {
          dispatch(LogoutUser());
          setLoading(false);
          return;
        }
        if (data.needsCourseSync) {
          setLoading(false);
          return navigate("/loading");
        }
        dispatch(LoginUser(data));
        setLoading(false);
      } catch {
        dispatch(LogoutUser());
        setLoading(false);
        navigate("/");
      }
    }

    if (!user?.loggedIn) {
      getAuth();
    } else {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (loading || !code) return;
    let active = true;
    const deletionCount = deletedRoutes.current.size;
    const cached =
      findCachedCourse(allCourseData, code) ||
      findCachedCourse(readAllCoursesCache(), code);
    const activate = (data) => {
      const years = data.children;
      const match = folderId ? findYearIndexForFolder(years, folderId) : -1;
      const index = match >= 0 ? match : years.length ? years.length - 1 : null;
      dispatch(AddNewCourseLocal(data));
      dispatch(ChangeCurrentCourse(years, code.toUpperCase()));
      dispatch(ChangeCurrentYearData(index, years[index]?.children || []));
      dispatch(ClearFolderHistory());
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
      dispatch(ClearFolderHistory());
    }

    const isStale = () =>
      !active ||
      (cached &&
        (deletionCount !== deletedRoutes.current.size ||
          activeLocation.current !== location));
    if (!cached || location.state?.refreshCourse) {
      fetchCourseTree(code)
        .then((data) => {
          if (isStale()) return;
          if (!data) {
            if (!cached) setCourseLoad({ code, status: "missing" });
            return;
          }
          dispatch(UpdateCourses(data));
          activate(data);
        })
        .catch(() => {
          if (isStale()) return;
          if (cached)
            toast.error("Couldn’t refresh the course. Showing saved data.");
          else setCourseLoad({ code, status: "error" });
        });
    }
    return () => {
      active = false;
    };
    // Folder navigation uses the already loaded course. Cache writes must not restart the request.
  }, [loading, code, attempt]);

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
      if (folderData?._id === folderId) return;

      const matched = findFolderById(currCourse, folderId);
      if (matched) {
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
        fetchFolder(folderId, code)
          .then((freshFolder) => {
            if (!active) return;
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
              dispatch(ChangeFolder(freshFolder));
            } else {
              toast.error("Folder not found!");
              navigate(`/browse/${code}`, { replace: true });
            }
          })
          .catch(() => {
            if (!active) return;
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

  const lastRefresh = useRef(refreshKey);
  useEffect(() => {
    if (lastRefresh.current === refreshKey) return;
    lastRefresh.current = refreshKey;
    if (!folderData?._id || !currCourseCode) return;
    let active = true;
    fetchCourseTree(currCourseCode)
      .then((data) => {
        if (!active) return;
        const updated = data && findFolderById(data.children, folderData._id);
        if (updated) dispatch(ChangeFolder(updated));
      })
      .catch(() => {
        if (active) toast.error("Could not refresh folder view.");
      });
    return () => {
      active = false;
    };
  }, [refreshKey, code, folderId, folderData?._id]);
  const HeaderText =
    folderData?.childType === "File"
      ? "Select a file..."
      : folderData?.childType === "Folder"
        ? "Select a folder..."
        : currCourse
          ? "No data available for this course"
          : "Select a course...";

  const handleBackClick = async () => {
    if (folderHistory.length > 0) {
      const previousFolder = folderHistory[folderHistory.length - 1];
      dispatch(PopFolderHistory());
      if (previousFolder && previousFolder._id) {
        dispatch(ChangeFolder(previousFolder));
        const isRootYear = currCourse.some((y) => y._id === previousFolder._id);
        if (isRootYear) {
          navigate(`/browse/${currCourseCode}`);
        } else {
          navigate(`/browse/${currCourseCode}/${previousFolder._id}`);
        }
      } else {
        navigate(`/browse/${currCourseCode}`);
      }
    } else {
      navigate(`/browse/${currCourseCode}`);
    }
  };

  const canGoBack =
    ready && (folderHistory.length > 0 || !!(folderId && folderData?._id));
  const allCourses = [
    ...(user.user?.courses || []),
    ...(user.localCourses || []),
    ...(user.user?.readOnly || []),
    ...(user.user?.previousCourses?.flatMap((sem) => sem.courses) || []),
  ];
  const allYears = currCourse || [];

  const noFolder =
    code && !ready ? (
      courseLoad?.code === code &&
      ["error", "missing"].includes(courseLoad.status) ? (
        <LoadError
          message={
            courseLoad.status === "missing"
              ? "Course not found."
              : "Couldn’t load this course."
          }
          onRetry={() => setAttempt((v) => v + 1)}
        />
      ) : (
        <SmallLoader text="Loading course..." />
      )
    ) : (
      <div className="empty-message">{HeaderText}</div>
    );
  const handleYearChange = (e) => {
    const selectedYearIndex = parseInt(e.target.value);
    if (selectedYearIndex !== currYear && !isNaN(selectedYearIndex)) {
      const selectedYear = allYears[selectedYearIndex];
      if (selectedYear) {
        dispatch(ClearFolderHistory()); // Clear folder history when changing years
        dispatch(
          ChangeCurrentYearData(selectedYearIndex, selectedYear.children),
        );
        dispatch(ChangeFolder(selectedYear));
        if (selectedYear._id) {
          navigate(`/browse/${currCourseCode}/${selectedYear._id}`);
        } else {
          navigate(`/browse/${currCourseCode}`);
        }
      }
    }
  };

  return (
    <Container color={"light"} type={"fluid"}>
      <div className="navbar-browse-screen">
        <NavBarBrowseScreen />
      </div>
      <div className="controller">
        {isMobile ? (
          <>
            <div className="mobile-content">
              <div className="mobile-dropdowns-compact">
                <div className="dropdown-group-compact">
                  <Dropdown
                    placeholder="Select Course"
                    value={code?.toUpperCase() || ""}
                    onValueChange={(value) => navigate(`/browse/${value}`)}
                    options={allCourses.map((course) => ({
                      value: course.code,
                      label: `${course.code}: ${course.name || course.code}`,
                    }))}
                  />
                </div>
                <div className="dropdown-group-compact">
                  <Dropdown
                    placeholder="Select Year"
                    value={
                      ready && currYear !== null && currYear !== undefined
                        ? currYear.toString()
                        : ""
                    }
                    onValueChange={(value) =>
                      handleYearChange({ target: { value } })
                    }
                    disabled={!currCourse || !allYears.length}
                    options={allYears.map((year, idx) => {
                      const count = getSubtreeFileCount(year);
                      const isYearEmpty = count === 0;
                      return {
                        value: idx.toString(),
                        label: `${year?.name || `Year ${idx + 1}`}${isYearEmpty ? " (Empty)" : ""}`,
                      };
                    })}
                  />
                </div>
              </div>
              <div className="files">
                {canGoBack && (
                  <button
                    className="mobile-back-btn-circular"
                    onClick={handleBackClick}
                  >
                    <i className="fa fa-arrow-left" aria-hidden="true"></i>
                    <span>Back</span>
                  </button>
                )}
                {!folderData ? (
                  noFolder
                ) : folderData?.childType === "File" ? (
                  folderData?.children?.length === 0 ? (
                    <p
                      className="empty-message"
                      key={folderData?._id || "empty-files"}
                    >
                      No files available.
                    </p>
                  ) : (
                    <FileController
                      files={folderData?.children}
                      isMobileView={isMobile}
                    />
                  )
                ) : folderData?.children?.length === 0 ? (
                  <div
                    className="empty-folder"
                    key={folderData?._id || "empty-folders"}
                  >
                    <p className="empty-message">No folders available.</p>
                  </div>
                ) : (
                  folderData?.children.map((folder, idx) => (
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
                      index={idx}
                    />
                  ))
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="left">
            <h4 className="heading">MY COURSES</h4>
            {user.user?.courses?.map((course, idx) => {
              return (
                <Collapsible
                  color={getColors(idx)}
                  key={`user-course-${idx}`}
                  course={course}
                  isReadOnly={false}
                />
              );
            })}
            {user.localCourses?.map((course, idx) => {
              return (
                <Collapsible
                  color={course.color}
                  key={`local-course-${idx}`}
                  course={course}
                />
              );
            })}

            {user.user?.readOnly?.length > 0 && (
              <h4 className="heading">OTHERS</h4>
            )}

            {user.user?.readOnly?.map((course, idx) => (
              <Collapsible
                color={course.color}
                key={`readonly-${idx}`}
                course={course}
                isReadOnly={true}
              />
            ))}

            {user.user?.previousCourses?.length > 0 && (
              <h4 className="heading">PREVIOUS COURSES</h4>
            )}
            {user.user?.previousCourses?.length > 0 &&
              user.user?.previousCourses?.map((semesterGroup, semIdx) => (
                <div key={semIdx}>
                  <h5 className="semester-subheading">
                    Semester {semesterGroup.semester} ({semesterGroup.year})
                  </h5>
                  {semesterGroup.courses.map((course, idx) => (
                    <Collapsible
                      color={getColors(idx)}
                      key={idx}
                      course={course}
                    />
                  ))}
                </div>
              ))}
          </div>
        )}
        {!isMobile && (
          <>
            <div className="middle">
              {folderData && (
                <FolderInfo
                  isBR={user.user.isBR}
                  path={folderData?.path ? folderData.path : ""}
                  name={folderData?.name ? folderData.name : HeaderText}
                  canDownload={folderData?.childType === "File"}
                  contributionHandler={contributionHandler}
                  folderId={folderData?._id}
                  courseCode={
                    currCourseCode ||
                    (folderData?.courses
                      ? folderData.courses[0]
                      : folderData.course)
                  }
                />
              )}
              <div className="files">
                {!folderData ? (
                  noFolder
                ) : folderData?.childType === "File" ? (
                  folderData?.children?.length === 0 ? (
                    <p
                      className="empty-message"
                      key={folderData?._id || "empty-files"}
                    >
                      No files available.
                    </p>
                  ) : (
                    <FileController files={folderData?.children} />
                  )
                ) : folderData?.children?.length === 0 ? (
                  <div
                    className="empty-folder"
                    key={folderData?._id || "empty-folders"}
                  >
                    <p className="empty-message">No folders available.</p>
                  </div>
                ) : (
                  folderData?.children.map((folder, idx) => (
                    <BrowseFolder
                      key={folder._id}
                      name={folder.name}
                      subject={
                        currCourseCode ||
                        (folder.courses ? folder.courses[0] : folder.course)
                      }
                      folderData={folder}
                      parentFolder={folderData}
                      index={idx}
                    />
                  ))
                )}
              </div>
            </div>
            <div className="right">
              {ready && (
                <YearInfo
                  key={currCourseCode}
                  onDeleted={onYearDeleted}
                  isBR={user.user.isBR}
                  courseCode={currCourseCode}
                  course={currCourse}
                  currYear={currYear}
                />
              )}
            </div>
          </>
        )}
      </div>

      {currCourseCode && folderData?._id && (
        <Share
          link={`${window.location.origin}/browse/${currCourseCode}/${folderData._id}`}
        />
      )}
      {!isMobile && <Contributions />}
    </Container>
  );
};

export default BrowseScreen;
