import { canViewFile } from "../../../../../../utils/folder-utils";
import FileDisplay from "../../../file-display";
import { useSelector } from "react-redux";

const FileController = ({ files, isMobileView = false }) => {
  const user = useSelector((state) => state.user.user);

  const visibleFiles =
    files?.filter((file) => canViewFile(file, user?.isBR)) || [];
  if (!visibleFiles.length)
    return (
      <p className="empty-message" role="status">
        {files?.length
          ? "No verified files yet. Files will appear here after review."
          : "No files available."}
      </p>
    );
  return visibleFiles
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((file) => (
      <FileDisplay file={file} key={file._id} isMobileView={isMobileView} />
    ));
};

export default FileController;
