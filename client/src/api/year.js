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
