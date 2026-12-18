import API from "./content-client";

export const verifyFile = async (file) => {
  const { data } = await API.put(`/files/verify/${file._id}`, {
    name: file.name,
  });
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
