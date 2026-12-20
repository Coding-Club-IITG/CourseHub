import { normalizeCode } from "../utils/user-courses";

const key = "coursehub.returnPath";
export function browsePath(code, folderId) {
  const path = "/browse/" + encodeURIComponent(normalizeCode(code));
  return folderId ? path + "/" + encodeURIComponent(folderId) : path;
}

function internalPath(value) {
  if (value === "/help" || value === "/profile" || value === "/browse")
    return value;
  const match =
    /^\/browse\/([a-z0-9][a-z0-9._+-]*)(?:\/([a-z0-9_-]+))?\/?$/i.exec(value);
  return match ? browsePath(match[1], match[2]) : null;
}
export function rememberDestination(path) {
  try {
    const target = internalPath(path);
    if (target) sessionStorage.setItem(key, target);
    else sessionStorage.removeItem(key);
  } catch {
    // Skip saving the destination if storage is blocked
  }
}
export function takeDestination() {
  try {
    const target = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    return internalPath(target);
  } catch {
    return null;
  }
}
