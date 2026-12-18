import { API_BASE_URL } from "./server.js";

export async function fetchStudents({ query, page, showBROnly, signal }) {
  const params = new URLSearchParams({ q: query, page });
  const endpoint = showBROnly ? "br/allBRs" : "student/search";
  const response = await fetch(`${API_BASE_URL}api/${endpoint}?${params}`, {
    credentials: "include",
    signal,
  });
  if (!response.ok) throw new Error("Failed to load students");
  const data = await response.json();
  const students = showBROnly ? data.brs : data.students;
  if (
    !Array.isArray(students) ||
    students.some((student) => !student?._id) ||
    !Number.isInteger(data.total) ||
    !Number.isInteger(data.pageSize) ||
    data.pageSize < 1
  ) {
    throw new Error("Invalid student list");
  }
  return {
    students,
    total: data.total,
    pageCount: Math.ceil(data.total / data.pageSize),
  };
}

export async function fetchStudentCourses(id, signal) {
  const response = await fetch(
    `${API_BASE_URL}api/student/${encodeURIComponent(id)}/courses`,
    {
      credentials: "include",
      signal,
    },
  );
  if (!response.ok) throw new Error("Failed to load courses");
  const { courses } = await response.json();
  if (!Array.isArray(courses)) throw new Error("Invalid courses");
  return courses;
}

// Refresh a single student's courses by deleting their UserUpdate record.
// Courses will be re-fetched when the student next logs in.
export const refreshStudentCourses = async (id) => {
  try {
    const response = await fetch(`${API_BASE_URL}api/student/refresh/${id}`, {
      method: "PUT",
      credentials: "include",
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(
        result.error || result.message || "Failed to refresh courses",
      );
    return result;
  } catch (error) {
    console.error("Error refreshing student courses:", error);
    throw error;
  }
};

// Delete a single student permanently.
export const deleteStudent = async (id) => {
  try {
    const response = await fetch(`${API_BASE_URL}api/student/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(
        result.error || result.message || "Failed to delete student",
      );
    return result;
  } catch (error) {
    console.error("Error deleting student:", error);
    throw error;
  }
};

// Semester reset - deletes all UserUpdate records and clears courses for every student.
export const semesterReset = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}api/student/semester-reset`, {
      method: "POST",
      credentials: "include",
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(
        result.error || result.message || "Semester reset failed",
      );
    return result;
  } catch (error) {
    console.error("Error during semester reset:", error);
    throw error;
  }
};
