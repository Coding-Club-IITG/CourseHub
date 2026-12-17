import { API_BASE_URL } from "./server.js";

async function readStudents(url, key) {
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) throw new Error("Failed to load students");

  const data = await response.json();
  const students = data?.[key];
  if (!Array.isArray(students) || students.some((student) => !student?._id)) {
    throw new Error("Invalid student list");
  }
  return { students };
}

export const fetchStudents = (brOnly = false) =>
  brOnly
    ? readStudents(API_BASE_URL + "api/br/allBRs", "brs")
    : readStudents(API_BASE_URL + "api/student/all", "students");

export const searchStudents = (query, brOnly = false) => {
  const params = new URLSearchParams({ q: query });
  if (brOnly) params.set("isBR", "true");
  return readStudents(
    API_BASE_URL + "api/student/search?" + params,
    "students",
  );
};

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
