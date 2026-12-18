import { API_BASE_URL } from "./server.js";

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

// Keep quoted fields and row numbers intact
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
