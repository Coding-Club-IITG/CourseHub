import "./styles.scss";
import { useState } from "react";
import { useSelector } from "react-redux";
import { useDispatch } from "react-redux";
import {
  ChangeFolder,
  PushFolderHistory,
} from "../../../../actions/file-browser-actions";
import { deleteFolder, renameFolder } from "../../../../api/folder";
import { toast } from "../../../../feedback";
import { RemoveDialog } from "../remove-dialog";
import { ItemActions, RenameDialog } from "../item-actions";
import { getSubtreeFileCount } from "../../../../utils/folder-utils";

import { useLocation, useNavigate } from "react-router-dom";

const BrowseFolder = ({
  name,
  subject,
  folderData,
  parentFolder,
  isMobileView = false,
}) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const currentFolder = useSelector((state) => state.fileBrowser.currentFolder);
  const isBR = useSelector((state) => state.user.user.isBR);
  const [showConfirm, setShowConfirm] = useState(false);
  const user = useSelector((state) => state.user.user);
  const courseCode =
    subject ||
    (folderData?.courses ? folderData.courses[0] : folderData?.course);
  const fileCount = getSubtreeFileCount(folderData, isBR);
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

  const [isEditing, setIsEditing] = useState(false);

  const setFolderName = async (newName) => {
    const renamedFolder = await renameFolder(folderData._id, newName);
    toast.success("Folder renamed successfully!");
    dispatch(
      ChangeFolder({
        ...currentFolder,
        children: (currentFolder?.children || []).map((child) =>
          child._id === folderData._id
            ? { ...child, name: renamedFolder.name }
            : child,
        ),
      }),
    );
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
      navigate(`/browse/${courseCode}/${folderData._id}`, {
        state: { parentPath },
      });
    }
  };

  const handleDelete = async () => {
    const response = await deleteFolder({
      folder: folderData,
      parentFolderId: parentFolder._id,
      courseCode,
    });
    if (!response?.success) throw new Error("Folder removal failed");
    toast.success(`Removed ${name} from ${courseCode}.`);
    dispatch(
      ChangeFolder({
        ...currentFolder,
        children: (currentFolder?.children || []).filter(
          (child) => child._id !== folderData._id,
        ),
      }),
    );
    setShowConfirm(false);
  };

  return (
    <>
      <div className="browse-folder">
        <button
          type="button"
          className="folder-open"
          title={name}
          onClick={() => onClick(folderData)}
        >
          <span className="name">{name}</span>
          <span className="file-count">
            {fileCount === 0
              ? "Empty"
              : `${fileCount} ${fileCount === 1 ? "file" : "files"}`}
          </span>
          <span className="subject">{courseCode}</span>
        </button>
        {!isMobileView && isBR && !isReadOnlyCourse && (
          <ItemActions
            name={name}
            actions={{
              Rename: () => setIsEditing(true),
              Delete: () => setShowConfirm(true),
            }}
          />
        )}
      </div>
      {isEditing && (
        <RenameDialog
          kind="folder"
          initialName={name}
          onSave={setFolderName}
          onCancel={() => setIsEditing(false)}
        />
      )}
      {showConfirm && !isMobileView && isBR && !isReadOnlyCourse && (
        <RemoveDialog
          kind="folder"
          item={folderData}
          courseCode={courseCode}
          onConfirm={handleDelete}
          onCancel={() => setShowConfirm(false)}
        />
      )}
    </>
  );
};

export default BrowseFolder;
