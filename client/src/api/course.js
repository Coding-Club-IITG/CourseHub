import axios from "axios";
axios.defaults.withCredentials = true;
import root from "./server";

export const getCourse = async (code) => {
  const resp = await axios.get(`${root}/api/course/${code}`);
  return resp;
};

export async function fetchCourseList(list) {
  const path = list === "current" ? "fetchCourses" : "fetchPreviousCourses";
  const { data } = await axios.post(`${root}/api/auth/${path}`);
  if (!Array.isArray(data.courses)) throw new Error("Invalid course list");
  return data.courses;
}
