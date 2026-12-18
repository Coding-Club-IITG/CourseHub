import { API_BASE_URL } from "./server.js";

// Fetch all courses that don't have a branch representative
export const fetchCoursesWithoutBR = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}api/br/coursesWithoutBR`, {
      credentials: "include",
    });
    if (!response.ok) throw new Error("Failed to load courses");
    return await response.json();
  } catch (error) {
    console.error("Error fetching courses without BR:", error);
    throw error;
  }
};

// Create a single BR
export const createBR = async (email) => {
  try {
    const response = await fetch(`${API_BASE_URL}api/br/create`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || result.error || "Failed to create BR");
    }

    return result;
  } catch (error) {
    console.error("Error creating single BR:", error);
    throw error;
  }
};

// Submit the original bytes so quoted fields and row numbers are preserved.
export const uploadBRs = async (file) => {
  const body = new FormData();
  body.set("file", file);
  const response = await fetch(`${API_BASE_URL}api/br/updateList`, {
    method: "POST",
    credentials: "include",
    body,
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.message || "Could not import this roster.");
  return result;
};

export const deleteBR = async (email) => {
  try {
    const response = await fetch(`${API_BASE_URL}api/br/delete`, {
      method: "DELETE",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: email }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || result.message || "Failed to delete BR");
    }
    return result;
  } catch (error) {
    console.error("Error deleting single BR:", error);
    throw error;
  }
};
