import { API_BASE_URL } from "./server.js";

export const fetchCourses = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}api/admin/dbcourses`, {
      credentials: "include",
    });
    if (!response.ok) {
      throw new Error(`Failed to load courses (${response.status})`);
    }

    const courses = await response.json();
    if (
      !Array.isArray(courses) ||
      courses.some(
        (course) =>
          typeof course?.code !== "string" ||
          !course.code.trim() ||
          typeof course.name !== "string" ||
          (course.children != null && !Array.isArray(course.children)),
      )
    ) {
      throw new Error("Invalid course list");
    }
    return courses;
  } catch (error) {
    console.error("Error fetching courses:", error);
    throw error;
  }
};

export const updateCourseName = async (code, newName, newCode) => {
  try {
    const safeCode = code.toLowerCase().trim();
    const response = await fetch(
      `${API_BASE_URL}api/admin/course/${safeCode}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: newName, newCode }),
        credentials: "include",
      },
    );
    if (!response.ok) throw new Error("Unable to update course");
    return await response.json();
  } catch (error) {
    console.error("Error updating course name:", error);
    throw error;
  }
};

export async function importCourses(file, revision, approved = []) {
  const options = { method: "POST", credentials: "include" };
  if (file) {
    options.body = new FormData();
    options.body.set("file", file);
    if (revision) {
      options.body.set("revision", revision);
      options.body.set("approved", JSON.stringify(approved));
    }
  } else {
    options.body = JSON.stringify({ revision });
    options.headers = { "Content-Type": "application/json" };
  }
  const endpoint = file ? "upload" : "catalogue";
  const response = await fetch(
    `${API_BASE_URL}api/admin/courses/${endpoint}`,
    options,
  );
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.message || "Course import unavailable.");
  return data;
}

// Preview which files would be deleted or kept
export async function retirementImpact(code) {
  const result = await fetch(
    API_BASE_URL +
      "api/admin/course/" +
      encodeURIComponent(code) +
      "/retirement",
    { credentials: "include" },
  );
  if (!result.ok) throw new Error("Could not review course");
  return result.json();
}
export const deleteCourse = async (code, revision) => {
  try {
    const safeCode = code.toLowerCase().trim();
    const response = await fetch(
      `${API_BASE_URL}api/admin/course/${safeCode}/delete`,
      {
        method: "DELETE",
        body: JSON.stringify({ revision }),
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
      },
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || "Failed to delete course");
    }

    return await response.json();
  } catch (error) {
    console.error("Error deleting course:", error);
    throw error;
  }
};

export const fetchCourseDashboardData = async (code) => {
  try {
    const safeCode = code.toLowerCase().trim();
    const response = await fetch(
      `${API_BASE_URL}api/admin/course/${safeCode}/dashboard`,
      {
        credentials: "include",
      },
    );

    if (!response.ok) {
      throw new Error("Failed to get dashboard data");
    }
    return await response.json();
  } catch (error) {
    console.error("Error fetching dashboard:", error);
    throw error;
  }
};

export const handleContribution = async (
  submission,
  action,
  pending,
  reason,
) => {
  const response = await fetch(`${API_BASE_URL}api/admin/contribution/action`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      submission,
      reason,
      action,
      files: pending.map(({ _id, name }) => ({ id: _id, name })),
    }),
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error(`Failed to ${action} contribution`);
  }
  return await response.json();
};

export const fetchPendingContributions = async (before) => {
  try {
    const response = await fetch(
      `${API_BASE_URL}api/admin/contribution/pending` +
        (before ? "?before=" + encodeURIComponent(before) : ""),
      {
        credentials: "include",
      },
    );

    if (!response.ok) {
      throw new Error("Failed to get pending contributions");
    }
    return await response.json();
  } catch (error) {
    console.error("Error fetching pending contributions:", error);
    throw error;
  }
};
