// Use the CourseHub file ID so the API can check access first
export function fileUrl(id, action, admin = false) {
  const origin = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
  const base = admin ? "/api/admin/files/" : "/api/files/";
  return origin + base + encodeURIComponent(id) + "/" + action;
}
