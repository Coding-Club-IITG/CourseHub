import axios from "axios";
axios.defaults.withCredentials = true;
import root from "./server";

export const getCourse = async (code) => {
  const resp = await axios.get(`${root}/api/course/${code}`);
  return resp;
};

async function refresh(path) {
  try {
    const { data } = await axios.post(`${root}/api/auth/${path}`);
    return Array.isArray(data.courses) ? data.courses : null;
  } catch {
    // Keep the last verified list when this particular period is unavailable.
    return null;
  }
}

export function fetchUserCoursesData() {
  return {
    current: refresh("fetchCourses"),
    history: refresh("fetchPreviousCourses"),
  };
}
