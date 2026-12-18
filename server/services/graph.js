import axios from "axios";
import { setTimeout as wait } from "node:timers/promises";
import { getAccessToken, rejectAccessToken } from "./drive-access.js";
import AppError from "../utils/app-error.js";

function deadline(signal, ms) {
  const timeout = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

function retryDelay(response, attempt) {
  const value = response?.headers?.["retry-after"];
  if (value && /^\d+$/.test(value)) return Number(value) * 1000;
  const date = Date.parse(value);
  if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  return 2 ** attempt * 500 + Math.random() * 250;
}

function failure(status) {
  if (status === 404) return new AppError(404, "Storage item not found");
  if (status === 416) return new AppError(416, "Invalid byte range");
  if (status === 412) return new AppError(409, "Storage item changed");
  if ([429, 503].includes(status))
    return new AppError(503, "Storage is busy. Try again later.");
  return new AppError(502, "Storage request failed");
}

// Authenticated requests never leave the fixed Graph host. An explicit
// rejection permits one token refresh. Only reads retry transient statuses.
export async function driveItem(id, options = {}) {
  if (typeof id !== "string" || !id.trim() || id === "." || id === "..")
    throw new AppError(400, "Invalid storage item");
  const { method = "get", action, uploadName, params, data, etag } = options;
  let url =
    "https://graph.microsoft.com/v1.0/me/drive/items/" + encodeURIComponent(id);
  if (uploadName)
    url += ":/" + encodeURIComponent(uploadName) + (action ? ":" : "");
  if (action) url += "/" + encodeURIComponent(action);
  const signal = deadline(options.signal, 15000);
  const until = Date.now() + 15000;
  let refreshed = false,
    retries = 0;
  while (!signal.aborted) {
    const token = await getAccessToken();
    try {
      return await axios.request({
        method,
        url,
        data,
        params,
        signal,
        maxRedirects: 0,
        timeout: 15000,
        headers: {
          Authorization: "Bearer " + token,
          ...(etag && { "If-Match": etag }),
        },
      });
    } catch (error) {
      const response = error.response;
      const status = response?.status;
      if (status === 401) {
        rejectAccessToken(token);
        if (!refreshed) {
          refreshed = true;
          continue;
        }
      }
      if (
        method !== "get" ||
        retries >= 2 ||
        ![429, 502, 503, 504].includes(status)
      )
        throw failure(status);
      const ms = retryDelay(response, retries++);
      if (Date.now() + ms >= until) throw failure(status);
      try {
        await wait(ms, undefined, { signal });
      } catch {
        break;
      }
    }
  }
  throw new AppError(504, "Storage request interrupted");
}

// Only pass URLs returned directly by the provider. Upload and download
// capabilities do not take Graph credentials and are never logged.
export async function transfer(
  url,
  { body, signal, responseType, range, start, end, size } = {},
) {
  try {
    const target = new URL(url);
    if (target.protocol !== "https:" || target.username || target.password)
      throw new Error();
    const upload = body !== undefined;
    return await axios.request({
      method: upload ? "put" : "get",
      url: target.href,
      data: body,
      timeout: 30000,
      signal: deadline(signal, 120000),
      maxRedirects: 0,
      responseType,
      ...(responseType === "arraybuffer" && {
        maxContentLength: 8 * 1024 * 1024,
      }),
      headers: upload
        ? {
            "Content-Range": `bytes ${start}-${end}/${size}`,
            "Content-Length": end - start + 1,
          }
        : range
          ? { Range: range }
          : {},
    });
  } catch (error) {
    error.response?.data?.destroy?.();
    const status = error.response?.status;
    const problem = failure(status);
    if (body && (!status || [416, 429, 500, 502, 503, 504].includes(status))) {
      problem.retryAfter = retryDelay(error.response, 0);
    }
    throw problem;
  }
}
