import axios from "axios";
import serverRoot from "./server";
import API from "./content-client";

export const verifyFile = async (fileId) => {
  const { data } = await API.put(`/files/verify/${fileId}`);
  return data;
};
export const getThumbnail = async (fileId) => {
  const { data } = await axios.post(`${serverRoot}/api/file/thumbnail`, {
    fileId: fileId,
  });
  return data;
};

export { fileUrl } from "../../../ui/file-url";

export const renameFile = async (fileId, newName) => {
  const { data } = await API.put(`/files/rename/${fileId}`, { newName });
  return data;
};
