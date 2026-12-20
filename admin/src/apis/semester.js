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
