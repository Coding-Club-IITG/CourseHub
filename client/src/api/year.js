import API from "./content-client";

export const addYear = async ({ name, course }) => {
  const { data } = await API.post("/year", {
    name,
    course,
    childType: "Folder",
    Children: [],
  });
  return data;
};

export const deleteYear = async ({ folder, courseCode }) => {
  const { data } = await API.delete("/year/delete", {
    data: { folder, courseCode },
  });
  return data;
};
