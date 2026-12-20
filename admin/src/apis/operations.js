import { API_BASE_URL } from "./server";

const path = API_BASE_URL + "api/admin/operations/";

export async function readOperations(route, body, signal) {
  const response = await fetch(path + route, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (response.status === 401) window.location.replace("/admin/login");
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.message || "Couldn’t load operations.");
  return data;
}

export const downloadUrl = path + "download";
