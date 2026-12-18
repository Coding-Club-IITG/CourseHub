import API from "./content-client";

export const createFolder = async ({
  name,
  course,
  parentFolder,
  childType,
}) => {
  const { data } = await API.post("/folder/create", {
    name,
    course,
    parentFolder,
    childType,
  });
  return data;
};

export const fetchFolder = async (folderId, courseCode) => {
  const url =
    "/folder/content/" +
    encodeURIComponent(folderId) +
    "?courseCode=" +
    encodeURIComponent(courseCode);
  const response = await API.get(url);
  if (response.status !== 200) {
    throw new Error("Failed to fetch folder data");
  }
  const data = response.data;
  return data;
};

export const renameFolder = async (folderId, newName) => {
  const response = await API.post("/folder/rename", {
    data: { folderId, newName },
  });
  if (response.status !== 200) {
    throw new Error("Failed to rename folder");
  }
  return response.data;
};

export async function archiveManifest(folderId, courseCode, signal) {
  const { data } = await API.get(
    "/folder/archive/" + encodeURIComponent(folderId),
    { params: { courseCode }, signal },
  );
  return data.entries;
}
