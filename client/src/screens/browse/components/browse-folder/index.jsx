import "./styles.scss";
import React, { useState } from "react";
import { useSelector } from "react-redux";
import { useDispatch } from "react-redux";
import { ChangeFolder, PushFolderHistory } from "../../../../actions/file-browser-actions";
import { deleteFolder, renameFolder } from "../../../../api/folder";
import { toast } from "react-toastify";
import { ConfirmDialog } from "./delete-folder-dialog";
import { FolderRename } from "./folder-rename.jsx";
import { getSubtreeFileCount } from "../../../../utils/folder-utils";

import { useLocation, useNavigate } from "react-router-dom";

const BrowseFolder = ({
    name,
    subject,
    folderData,
    parentFolder,
    isMobileView = false,
    index = 0,
}) => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const location = useLocation();
    const currentFolder = useSelector((state) => state.fileBrowser.currentFolder);
    const isBR = useSelector((state) => state.user.user.isBR);
    const [showConfirm, setShowConfirm] = useState(false);
    const user = useSelector((state) => state.user.user);
    const courseCode = subject || (folderData?.courses ? folderData.courses[0] : folderData?.course);
    const fileCount = getSubtreeFileCount(folderData);
    const isReadOnlyCourse =
        user?.readOnly?.some((c) => c.code.toLowerCase() === courseCode?.toLowerCase()) &&
        !user?.courses?.some((c) => c.code.toLowerCase() === courseCode?.toLowerCase()) &&
        !(
            user?.previousCourses?.some((sem) =>
                sem.courses.some((c) => c.code.toLowerCase() === courseCode?.toLowerCase())
            )
        );

    const [isEditing, setIsEditing] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    const setFolderName = async (newName) => {
        try {
            const renamedFolder = await renameFolder(folderData._id, newName);
            toast.success("Folder renamed successfully!");
            dispatch(
                ChangeFolder({
                    ...currentFolder,
                    children: (currentFolder?.children || []).map((child) =>
                        child._id === folderData._id ? { ...child, name: renamedFolder.name } : child
                    ),
                })
            );
        } catch (err) {
            toast.error("Failed to rename folder");
        }
    };

    const onClick = (folderData) => {
        if (currentFolder) {
            dispatch(PushFolderHistory(currentFolder));
        }
        dispatch(ChangeFolder(folderData));
        if (courseCode && folderData?._id) {
            // Carry the ancestor path in router state so the back button survives refreshes.
            const parentPath = [...(location.state?.parentPath || [])];
            if (currentFolder?._id) parentPath.push(currentFolder._id);
            navigate(`/browse/${courseCode}/${folderData._id}`, { state: { parentPath } });
        }
    };

    const handleDelete = async (e) => {
        if (isDeleting) return;
        try {
            setIsDeleting(true);
            await deleteFolder({ folder: folderData, parentFolderId: parentFolder._id, courseCode });
            toast.success("Folder deleted successfully!");
            dispatch(
                ChangeFolder({
                    ...currentFolder,
                    children: (currentFolder?.children || []).filter(
                        (child) => child._id !== folderData._id
                    ),
                })
            );
            setShowConfirm(false);
        } catch (err) {
            toast.error("Failed to delete folder.");
        } finally {
            setIsDeleting(false);
        }
    };

    const cancelDelete = () => {
        if (isDeleting) return;
        setShowConfirm(false);
    };

    return (
        <>
            <div
                className="browse-folder"
                onClick={() => onClick(folderData)}
                style={{ animationDelay: `${Math.min(index * 30, 150)}ms` }}
            >
                <div className="content">
                    <div className="top">
                        <p className="path">{""}</p>
                        {!isEditing ? (
                            <div className="name-container">
                                <span className="name">
                                    {name ? name : "Name"}
                                    {!isMobileView && isBR && !isReadOnlyCourse && (
                                        <div
                                            className="rename-tick"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setIsEditing(true);
                                            }}
                                        ></div>
                                    )}
                                </span>
                                <span className="file-count" title={`${fileCount} files in subtree`}>
                                    {fileCount === 0 ? "EMPTY" : `${fileCount} ${fileCount === 1 ? "FILE" : "FILES"}`}
                                </span>
                            </div>
                        ) : (
                            <FolderRename
                                initialName={name}
                                onCancel={() => setIsEditing(false)}
                                onSave={(newName) => {
                                    setFolderName(newName);
                                    setIsEditing(false);
                                }}
                            />
                        )}
                        {!isMobileView && isBR && !isReadOnlyCourse && (
                            <span
                                className="delete"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setShowConfirm(true);
                                }}
                                title="Delete folder"
                            ></span>
                        )}
                    </div>
                    <div className="bottom">
                        <p className="subject">
                            {subject ? subject.toUpperCase() : "Subject Here"}
                        </p>
                    </div>
                </div>
            </div>
            {!isMobileView && isBR && !isReadOnlyCourse && (
                <ConfirmDialog
                    isOpen={showConfirm}
                    type="delete"
                    onConfirm={handleDelete}
                    onCancel={cancelDelete}
                    isLoading={isDeleting}
                />
            )}
        </>
    );
};

export default BrowseFolder;
