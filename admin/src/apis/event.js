import { API_BASE_URL } from "./server.js";

export async function semester({
  term,
  kind,
  file,
  options,
  part = false,
} = {}) {
  const params = new URLSearchParams();
  if (term) params.set("term", term);
  if (kind) params.set("kind", kind);
  const init = { credentials: "include" };
  let path = "api/admin/semester";
  if (file) {
    path += part ? "/part" : "/upload";
    init.method = "POST";
    init.body = new FormData();
    init.body.set("file", file);
    if (!part) init.body.set("options", JSON.stringify(options));
  } else if (kind) {
    init.method = "POST";
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify({ ...options, kind, term });
  }
  const r = await fetch(API_BASE_URL + path + "?" + params, init);
  const data = await r.json();
  if (!r.ok)
    throw new Error(data.message || "Check the selected semester and file.");
  return data;
}

export async function timetable(scope, action, data = {}) {
  const url = API_BASE_URL + "api/event/admin/timetable",
    read = action === "read";
  const body = JSON.stringify({ ...data, ...scope, action });
  if (new Blob([body]).size > 100 * 1024)
    throw new Error("The two CSV files must fit within 100 KiB combined.");
  const response = await fetch(
    read ? url + "?" + new URLSearchParams(scope) : url,
    {
      credentials: "include",
      ...(!read && {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      }),
    },
  );
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "Timetable unavailable.");
  return result;
}
