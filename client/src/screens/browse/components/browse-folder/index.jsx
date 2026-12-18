import { isReadOnly } from "../../../../utils/user-courses";
import "./styles.scss";
import { useId, useState } from "react";
import { useSelector } from "react-redux";
import { useDispatch } from "react-redux";
import { UpdateFolder } from "../../../../actions/file-browser-actions";
import { deleteFolder, renameFolder } from "../../../../api/folder";
import { toast } from "../../../../feedback";
import { RemoveDialog } from "../remove-dialog";
import { ItemName, DeleteItem } from "../item-name";
import { getSubtreeFileCount } from "../../../../utils/folder-utils";

import { useNavigate } from "react-router-dom";

const BrowseFolder = ({
  name,
  subject,
  folderData,
  parentFolder,
  isMobileView = false,
}) => {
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
  const isReadOnlyCourse = isReadOnly(user, courseCode);

  const canManage = !isMobileView && isBR && !isReadOnlyCourse;
  const countId = useId();
  const onClick = (folderData) => {
    if (courseCode && folderData?._id)
      navigate(`/browse/${courseCode}/${folderData._id}`);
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
      <div className="browse-folder">
        <ItemName
          name={name}
          id={folderData._id}
          kind="folder"
          description={countId}
          onOpen={() => onClick(folderData)}
          onRename={
            canManage
              ? async (value) =>
                  (await renameFolder(folderData._id, value)).name
              : undefined
          }
        />
        <span className="file-count" id={countId}>
          {fileCount === null
            ? "…"
            : fileCount === 0
              ? "Empty"
              : `${fileCount} ${fileCount === 1 ? "file" : "files"}`}
        </span>
        {canManage && (
          <DeleteItem name={name} onClick={() => setShowConfirm(true)} />
        )}
      </div>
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
