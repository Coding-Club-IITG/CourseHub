import formatLongText from "../../../../utils/format-long-text";
import { capitalise } from "../../../../utils/capitalise";
import "./styles.scss";
import { useState } from "react";
import { DeleteCourseAPI } from "../../../../api/user";
import { ActionDialog } from "../../../../components/ui/dialog";
const CourseCard = ({
  code,
  color,
  name,
  type,
  setClicked,
  isReadOnly,
  onCourseRemoved,
}) => {
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  const [isRemoving, setIsRemoving] = useState(false);

  const handleRemove = async () => {
    if (isRemoving) return;
    try {
      setError("");
      setIsRemoving(true);
      await DeleteCourseAPI(code);
      setIsRemoving(false);
      setShowConfirm(false);
      if (onCourseRemoved) {
        onCourseRemoved(code);
      } else {
        location.reload();
      }
    } catch {
      setError("Couldn’t remove this course. Try again.");
      setIsRemoving(false);
    }
  };
  return type === "ADD" ? (
    <button type="button" className="coursecard ADD" onClick={setClicked}>
      <span className="content">
        <i className="fa fa-xl fa-plus" aria-hidden="true" />
        Add Course
      </span>
    </button>
  ) : (
    <>
      <div className="coursecard" style={{ backgroundColor: color }}>
        <button
          type="button"
          className="card-content"
          aria-label={`Open ${code} ${name}`}
          onClick={setClicked}
        >
          <span className="code">{code}</span>
          <span className="name">
            {name ? formatLongText(capitalise(name), 39) : "Name unavailable"}
          </span>
        </button>
        {isReadOnly && (
          <button
            type="button"
            className="remove-course"
            aria-label={`Remove ${code} from Others`}
            onClick={() => {
              setError("");
              setShowConfirm(true);
            }}
          />
        )}
      </div>
      {showConfirm && (
        <ActionDialog
          title={`Remove ${code} from Others?`}
          description="Only your read-only shortcut will be removed. The course and its files will stay available."
          confirm="Remove"
          pending="Removing…"
          busy={isRemoving}
          error={error}
          tone="danger"
          onConfirm={handleRemove}
          onCancel={() => setShowConfirm(false)}
        />
      )}
    </>
  );
};

export default CourseCard;
