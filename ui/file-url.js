// Use local IDs for every operation. The server resolves the storage item
// after identifying the viewer from the appropriate application session.
export function fileUrl(id, action, admin = false) {
  const origin = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
  const base = admin ? "/api/admin/files/" : "/api/files/";
  return origin + base + encodeURIComponent(id) + "/" + action;
}
