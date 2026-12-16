import formatLongText from "../../../../utils/format-long-text";
import { capitalise } from "../../../../utils/capitalise";
import "./styles.scss";
import { useState } from "react";
import { DeleteCourseAPI } from "../../../../api/user";
import { toast } from "react-toastify";
import { ConfirmDialog } from "./remove-course-dialog";
const CourseCard = ({ code, color, name, type, setClicked, isReadOnly, onCourseRemoved }) => {
    const [showConfirm, setShowConfirm] = useState(false);
    const [isRemoving, setIsRemoving] = useState(false);

    const handleRemove = async () => {
        if (isRemoving) return;
        try {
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
            toast.error("Something went wrong!");
            setIsRemoving(false);
            setShowConfirm(false);
        }
    };

    const cancelRemove = () => {
        if (isRemoving) return;
        setShowConfirm(false);
    };

    return type === "ADD" ? (
        <div className="coursecard ADD" onClick={setClicked}>
            <div className="content">
                <i className="fa fa-xl fa-plus" aria-hidden="true"></i>
                <p>Add Course</p>
            </div>
        </div>
    ) : (
        <>
            <div className="coursecard" style={{ backgroundColor: color }}>
                {isReadOnly && (
                    <span
                        className="remove-course"
                        onClick={() => {
                            setShowConfirm(true);
                        }}
                    ></span>
                )}

                <div className="card-content" onClick={setClicked}>
                    <div
                        style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                        }}
                    >
                        <p className="code">{code ? code : "code"}</p>
                    </div>
                    <div className="name">
                        <p>{name ? formatLongText(capitalise(name), 39) : "Name Unavailable"}</p>
                    </div>
                </div>
            </div>
            {showConfirm && (
                <ConfirmDialog
                    isOpen={showConfirm}
                    type="delete"
                    onConfirm={handleRemove}
                    onCancel={cancelRemove}
                    isLoading={isRemoving}
                />
            )}
        </>
    );
};

export default CourseCard;
