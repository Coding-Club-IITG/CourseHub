import { toast } from "../../../../feedback";
import { useState } from "react";
import { useSelector } from "react-redux";
import { deleteYear } from "../../../../api/year";
import { useDispatch } from "react-redux";
import {
  ChangeCurrentYearData,
  ChangeCurrentCourse,
  ChangeFolder,
  UpdateCourses,
  ClearFolderHistory,
  RefreshCurrentFolder,
} from "../../../../actions/file-browser-actions";

import { AddYearDialog } from "./add-year-dialog";
import { RemoveDialog } from "../remove-dialog";
import { getSubtreeFileCount } from "../../../../utils/folder-utils";
import { useNavigate } from "react-router-dom";

const YearInfo = ({
  isBR,
  courseCode,
  course, // years list
  currYear,
  onDeleted,
}) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [showConfirm, setShowConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const user = useSelector((state) => state.user.user);
  const isReadOnlyCourse =
    user?.readOnly?.some(
      (c) => c.code.toLowerCase() === courseCode?.toLowerCase(),
    ) &&
    !user?.courses?.some(
      (c) => c.code.toLowerCase() === courseCode?.toLowerCase(),
    ) &&
    !user?.previousCourses?.some((sem) =>
      sem.courses.some(
        (c) => c.code.toLowerCase() === courseCode?.toLowerCase(),
      ),
    );

  const handleAdded = (latestCourse) => {
    setShowConfirm(false);
    const selectedYearId = course?.[currYear]?._id;
    const latestYears = Array.isArray(latestCourse.children)
      ? latestCourse.children
      : [];

    let nextYearIndex = 0;
    if (selectedYearId) {
      const existingYearIndex = latestYears.findIndex(
        (y) => y._id === selectedYearId,
      );
      if (existingYearIndex >= 0) {
        nextYearIndex = existingYearIndex;
      }
    }

    const nextYearFolder = latestYears[nextYearIndex] || null;
    const nextYearChildren = Array.isArray(nextYearFolder?.children)
      ? nextYearFolder.children
      : [];

    dispatch(UpdateCourses(latestCourse));
    dispatch(ChangeCurrentCourse(latestYears, latestCourse.code));
    dispatch(ChangeCurrentYearData(nextYearIndex, nextYearChildren));
    dispatch(ChangeFolder(nextYearFolder));
    dispatch(ClearFolderHistory());
    dispatch(RefreshCurrentFolder());

    if (courseCode && nextYearFolder?._id) {
      navigate(`/browse/${courseCode}/${nextYearFolder._id}`);
    }
  };

  const handleConfirmDeleteYear = async () => {
    const response = await deleteYear({ folder: deleteTarget, courseCode });
    if (!response?.success) throw new Error("Year removal failed");
    onDeleted(deleteTarget);
    toast.success(`Removed ${deleteTarget.name} from ${courseCode}.`);
    setDeleteTarget(null);
  };
  return (
    <>
      <div>
        <div className="year-content">
          {course &&
            course.map((year, idx) => {
              const fileCount = getSubtreeFileCount(year, isBR);
              const isEmpty = fileCount === 0;

              return (
                <div key={year?._id}>
                  <span
                    className={`year ${currYear === idx ? "selected" : ""}`}
                    onClick={() => {
                      dispatch(ClearFolderHistory());
                      dispatch(
                        ChangeCurrentYearData(idx, course[idx]?.children || []),
                      );
                      dispatch(ChangeFolder(course[idx]));
                      if (courseCode && course[idx]?._id) {
                        navigate(`/browse/${courseCode}/${course[idx]._id}`);
                      } else if (courseCode) {
                        navigate(`/browse/${courseCode}`);
                      }
                    }}
                  >
                    <div className="year-title-wrapper">
                      <span>{year.name}</span>
                      {isEmpty && (
                        <span
                          className="empty-indicator"
                          title="This year contains no files"
                        >
                          EMPTY
                        </span>
                      )}
                    </div>
                    {isBR && !isReadOnlyCourse ? (
                      <button
                        type="button"
                        className="delete"
                        aria-label={`Delete year ${year.name}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setDeleteTarget(year);
                        }}
                        title="Delete Year"
                      />
                    ) : null}
                  </span>
                </div>
              );
            })}
        </div>
        {isBR && !isReadOnlyCourse ? (
          <>
            {deleteTarget && (
              <RemoveDialog
                kind="year"
                item={deleteTarget}
                courseCode={courseCode}
                onConfirm={handleConfirmDeleteYear}
                onCancel={() => setDeleteTarget(null)}
              />
            )}
            {course && (
              <div className="year-content year add-year">
                <button type="button" onClick={() => setShowConfirm(true)}>
                  <span className="text">New Year</span>
                </button>
                {showConfirm && (
                  <AddYearDialog
                    courseCode={courseCode}
                    course={course}
                    onAdded={handleAdded}
                    onCancel={() => setShowConfirm(false)}
                  />
                )}
              </div>
            )}
          </>
        ) : null}
      </div>
    </>
  );
};

export default YearInfo;
