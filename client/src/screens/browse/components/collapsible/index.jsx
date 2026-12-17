import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useParams } from "react-router-dom";
import FolderController from "./components/folder-controller";
import { capitalise } from "../../../../utils/capitalise";
import "./styles.scss";

const Collapsible = ({ course, color }) => {
  const { code } = useParams();
  const navigate = useNavigate();
  const normalizedCode = course.code?.replaceAll(" ", "").toUpperCase();
  const isCurrent = code?.toUpperCase() === normalizedCode;
  const [open, setOpen] = useState(isCurrent);
  const yearTree = useSelector(
    (state) => state.fileBrowser.currentYearFolderStructure,
  );
  const activeCode = useSelector(
    (state) => state.fileBrowser.currentCourseCode,
  );
  useEffect(() => {
    setOpen(isCurrent);
  }, [isCurrent]);
  const onClick = () => {
    if (isCurrent) {
      setOpen((v) => !v);
      return;
    }
    navigate(`/browse/${normalizedCode}`, { state: { refreshCourse: true } });
  };
  const showTree =
    isCurrent &&
    activeCode?.toUpperCase() === normalizedCode &&
    Array.isArray(yearTree);
  return (
    <div className={`collapsible ${open}`}>
      <button
        type="button"
        aria-expanded={open}
        className="main"
        onClick={onClick}
      >
        <div
          className="color"
          style={{ backgroundColor: color ? color : "#6F8FFE" }}
        ></div>
        <div className="content">
          <div className="text">
            <p className="code">
              {course.code ? course.code.toUpperCase() : "CL 301"}
            </p>
            <p className="name">
              {course.name ? capitalise(course.name) : "Name Unavailable"}
            </p>
          </div>
          <div className="arrow"></div>
        </div>
      </button>
      <div className="collapsible-content" hidden={!open}>
        {open && showTree && <FolderController folders={yearTree} />}
      </div>
    </div>
  );
};

export default Collapsible;
