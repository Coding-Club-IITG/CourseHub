import axios from "axios";
import qs from "querystring";
import AppError from "../utils/app-error.js";
import settings from "../config/onedrive.js";
import OneDriveCredential, {
  ONEDRIVE_CREDENTIAL_ID,
} from "../modules/onedrive/onedrive-credential.model.js";
let cachedAccessToken = null;
let tokenExpiry = 0;
let refreshPromise = null;
export async function getAccessToken() {
  if (cachedAccessToken && Date.now() < tokenExpiry) {
    return cachedAccessToken;
  }
  if (refreshPromise) {
    return await refreshPromise;
  }

  refreshPromise = (async () => {
    const data = await refreshAccessToken();

    cachedAccessToken = data.access_token;

    tokenExpiry = Date.now() + (data.expires_in - 60) * 1000;

    return cachedAccessToken;
  })();
  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

// A late 401 for an older token must not discard a refresh in progress.
export function rejectAccessToken(rejected) {
  if (rejected !== cachedAccessToken) return;
  cachedAccessToken = null;
  tokenExpiry = 0;
}

async function refreshAccessToken() {
  let credential;
  try {
    credential = await OneDriveCredential.findById(ONEDRIVE_CREDENTIAL_ID)
      .select("+refreshToken")
      .lean();
  } catch {
    throw new AppError(503, "OneDrive authorization storage is unavailable");
  }
  if (!credential?.refreshToken) {
    throw new AppError(503, "OneDrive authorization is not provisioned");
  }
  const data = qs.stringify({
    client_id: settings.clientId,
    client_secret: settings.clientSecret,
    refresh_token: credential.refreshToken,
    grant_type: "refresh_token",
  });

  const config = {
    method: "post",
    url: `https://login.microsoftonline.com/${settings.tenantId}/oauth2/v2.0/token`,
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Host: "login.microsoftonline.com",
    },
    data,
  };
  let response;
  try {
    response = await axios.post(config.url, config.data, {
      headers: config.headers,
      timeout: 10000,
      signal: AbortSignal.timeout(10000),
      maxRedirects: 0,
    });
  } catch {
    throw new AppError(502, "OneDrive authorization refresh failed");
  }
  if (
    typeof response.data?.access_token !== "string" ||
    !response.data.access_token ||
    !Number.isFinite(Number(response.data.expires_in)) ||
    Number(response.data.expires_in) <= 0
  ) {
    throw new AppError(502, "OneDrive authorization refresh failed");
  }
  if (response.data.refresh_token) {
    try {
      const result = await OneDriveCredential.updateOne(
        { _id: ONEDRIVE_CREDENTIAL_ID, refreshToken: credential.refreshToken },
        { $set: { refreshToken: response.data.refresh_token } },
        { runValidators: true },
      );
      if (result.matchedCount !== 1) throw new Error("Credential disappeared");
    } catch {
      throw new AppError(503, "OneDrive authorization could not be saved");
    }
  }

  return response.data;
}
