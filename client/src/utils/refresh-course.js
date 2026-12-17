import { getCourse } from "../api/course";

export async function fetchCourseTree(code) {
  const { data } = await getCourse(code.toUpperCase());
  if (data?.found === false) return null;
  if (!data?.found || !data.code || !Array.isArray(data.children))
    throw new Error("Invalid course data");
  return data;
}
