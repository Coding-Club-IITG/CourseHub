import FileDisplay from "../../../file-display";
import { useSelector } from "react-redux";

const FileController = ({ files, isMobileView = false }) => {
  const user = useSelector((state) => state.user.user);

  if (!files) return null;
  const visibleFiles = files.filter((file) => {
    if (user?.isBR) return true;
    return file.isVerified;
  });

  return visibleFiles
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((file) => (
      <FileDisplay file={file} key={file._id} isMobileView={isMobileView} />
    ));
};

export default FileController;
