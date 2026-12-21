import { removalMessage } from "../../../../../../ui/deletion";
import { isReadOnly } from "../../../../utils/user-courses";
import "./styles.scss";
import { useId, useState } from "react";
import { useSelector } from "react-redux";
import { useDispatch } from "react-redux";
import { UpdateFolder } from "../../../../actions/file-browser-actions";
import { renameFolder } from "../../../../api/folder";
import { toast } from "../../../../feedback";
import { RemoveDialog } from "../remove-dialog";
import { ItemName, DeleteItem } from "../item-name";
import { getSubtreeFileCount } from "../../../../utils/folder-utils";

import { useNavigate } from "react-router-dom";

const BrowseFolder = ({ name, subject, folderData, isMobileView = false }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const currentFolder = useSelector((state) => state.fileBrowser.currentFolder);
  const isBR = useSelector((state) => state.user.user.isBR);
  const [showConfirm, setShowConfirm] = useState(false);
  const user = useSelector((state) => state.user.user);
  const courseCode =
    subject ||
    (folderData?.courses ? folderData.courses[0] : folderData?.course);
  const fileCount = getSubtreeFileCount(folderData, isBR);
  const isReadOnlyCourse = isReadOnly(user, courseCode, folderData?.courses);

  const canManage = !isMobileView && isBR && !isReadOnlyCourse;

  const onClick = (folderData) => {
    if (courseCode && folderData?._id)
      navigate(`/browse/${courseCode}/${folderData._id}`);
  };
  const handleDelete = (result) => {
    toast.success(removalMessage(result, "Folder"));
    dispatch(
      UpdateFolder({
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
      <FolderCard
        name={name}
        id={folderData._id}
        fileCount={fileCount}
        onOpen={() => onClick(folderData)}
        onRename={
          canManage
            ? async (value) => renameFolder(folderData._id, value)
            : undefined
        }
        onDelete={canManage ? () => setShowConfirm(true) : undefined}
      />
      {showConfirm && canManage && (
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

export function FolderCard({
  name,
  id,
  fileCount,
  onOpen,
  onRename,
  onDelete,
}) {
  const countId = useId();
  return (
    <div className="browse-folder" data-tour="folder">
      <ItemName
        name={name}
        id={id}
        kind="folder"
        description={countId}
        onOpen={onOpen}
        onRename={onRename}
      />
      <span className="file-count" id={countId}>
        {fileCount === null
          ? "…"
          : fileCount === 0
            ? "Empty"
            : `${fileCount} ${fileCount === 1 ? "file" : "files"}`}
      </span>
      {onDelete && <DeleteItem name={name} onClick={onDelete} />}
    </div>
  );
}
