import { removalMessage } from "../../../../../../ui/deletion";
import { isReadOnly } from "../../../../utils/user-courses";
import { toast } from "../../../../feedback";
import { useState } from "react";
import { useSelector } from "react-redux";
import { useDispatch } from "react-redux";
import {
  ChangeCurrentYearData,
  ChangeCurrentCourse,
  ChangeFolder,
  UpdateCourses,
} from "../../../../actions/file-browser-actions";

import { AddYearDialog } from "./add-year-dialog";
import { RemoveDialog } from "../remove-dialog";
import { getSubtreeFileCount } from "../../../../utils/folder-utils";
import { useNavigate } from "react-router-dom";

const YearInfo = ({
  isBR,
  courseCode,
  course,
  currYear,
  onDeleted,
  onSelect,
}) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [showConfirm, setShowConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const user = useSelector((state) => state.user.user);
  const isReadOnlyCourse = isReadOnly(user, courseCode);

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

    if (courseCode && nextYearFolder?._id) {
      navigate(`/browse/${courseCode}/${nextYearFolder._id}`);
    }
  };

  const handleConfirmDeleteYear = (result) => {
    onDeleted(deleteTarget);
    toast.success(removalMessage(result, "Year"));
    setDeleteTarget(null);
  };
  return (
    <>
      <div>
        <div data-tour="years" className="year-content">
          <YearRows
            course={course}
            currYear={currYear}
            isBR={isBR}
            canManage={(year) =>
              isBR && !isReadOnly(user, courseCode, year.courses)
            }
            onSelect={onSelect}
            onDelete={setDeleteTarget}
          />
        </div>
        {isBR ? (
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
            {course && !isReadOnlyCourse && (
              <div className="year-content year add-year">
                <NewYearButton onClick={() => setShowConfirm(true)} />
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

export function YearRows({
  course,
  currYear,
  isBR,
  canManage,
  onSelect,
  onDelete,
}) {
  return (
    course &&
    course.map((year, idx) => {
      const fileCount = getSubtreeFileCount(year, isBR);
      const isEmpty = fileCount === 0;

      return (
        <div
          key={year._id}
          className={currYear === idx ? "year selected" : "year"}
        >
          <button
            type="button"
            aria-current={currYear === idx ? "true" : undefined}
            className="year-title-wrapper"
            onClick={() => onSelect?.(idx)}
          >
            <span>{year.name}</span>
            {isEmpty && (
              <span
                className="empty-indicator"
                title="This year contains no files"
              >
                EMPTY
              </span>
            )}
          </button>
          {(typeof canManage === "function" ? canManage(year) : canManage) ? (
            <button
              type="button"
              className="delete"
              aria-label={`Delete year ${year.name}`}
              onClick={() => onDelete?.(year)}
              title="Delete Year"
            />
          ) : null}
        </div>
      );
    })
  );
}
export function NewYearButton({ onClick }) {
  return (
    <button data-tour="new-year" type="button" onClick={onClick}>
      <span className="text">New Year</span>
    </button>
  );
}
