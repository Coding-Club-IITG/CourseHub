import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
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

// A late 401 for an old token shouldn't clear its replacement
export function rejectAccessToken(rejected) {
  if (rejected !== cachedAccessToken) return;
  cachedAccessToken = null;
  tokenExpiry = 0;
}

// Serialize refresh token rotation across the API and background processes
async function claimCredential(refreshClaim) {
  const stop = Date.now() + 10000;
  do {
    const credential = await OneDriveCredential.findOneAndUpdate(
      {
        _id: ONEDRIVE_CREDENTIAL_ID,
        $or: [{ refreshUntil: null }, { refreshUntil: { $lte: new Date() } }],
      },
      { $set: { refreshClaim, refreshUntil: new Date(Date.now() + 20000) } },
      { returnDocument: "after", timestamps: false },
    )
      .select("+refreshToken")
      .lean();
    if (credential) return credential;
    if (!(await OneDriveCredential.exists({ _id: ONEDRIVE_CREDENTIAL_ID })))
      throw new AppError(503, "OneDrive authorization is not provisioned");
    await wait(150 + Math.random() * 100);
  } while (Date.now() < stop);
  throw new AppError(503, "OneDrive authorization refresh is busy");
}

async function refreshAccessToken() {
  const key = { _id: ONEDRIVE_CREDENTIAL_ID, refreshClaim: randomUUID() };
  const release = { $unset: { refreshClaim: 1, refreshUntil: 1 } };
  try {
    const credential = await claimCredential(key.refreshClaim);
    const data = await exchange(credential);
    const result = await OneDriveCredential.updateOne(
      { ...key, refreshToken: credential.refreshToken },
      {
        ...release,
        ...(data.refresh_token && {
          $set: { refreshToken: data.refresh_token },
        }),
      },
      { runValidators: true },
    );
    if (!result.matchedCount)
      throw new AppError(503, "OneDrive authorization changed");
    return data;
  } catch (error) {
    await OneDriveCredential.updateOne(key, release, {
      timestamps: false,
    }).catch(() => {});
    if (error instanceof AppError) throw error;
    throw new AppError(503, "OneDrive authorization storage is unavailable");
  }
}

async function exchange(credential) {
  if (!credential.refreshToken)
    throw new AppError(503, "OneDrive authorization is not provisioned");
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
  return response.data;
}
