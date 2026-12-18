import API from "./content-client";

export const verifyFile = async (fileId) => {
  const { data } = await API.put(`/files/verify/${fileId}`);
  return data;
};
export const getThumbnail = async (id) => {
  const { data } = await API.post("/file/thumbnail", { id });
  return data;
};

export { fileUrl } from "../../../ui/file-url";

export const renameFile = async (fileId, newName) => {
  const { data } = await API.put(`/files/rename/${fileId}`, { newName });
  return data;
};
