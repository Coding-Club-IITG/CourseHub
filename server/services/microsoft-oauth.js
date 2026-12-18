import { createHash, randomBytes } from "node:crypto";
import axios from "axios";
import AppError from "../utils/app-error.js";

export const instituteTenant = "850aa78d-94e1-4bc6-9cf3-8c11b530701c";
const randomValue = () => randomBytes(32).toString("base64url");
export const challenge = (value) =>
  createHash("sha256").update(value).digest("base64url");

function parameters({ tenant = instituteTenant, redirectUri, scope }) {
  const clientId = process.env.AZURE_CLIENT_ID;
  if (
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(tenant) ||
    !clientId ||
    !process.env.AZURE_CLIENT_SECRET ||
    !redirectUri
  ) {
    throw new AppError(503, "Sign-in unavailable");
  }
  return {
    endpoint: "https://login.microsoftonline.com/" + tenant + "/oauth2/v2.0/",
    fields: { client_id: clientId, redirect_uri: redirectUri, scope },
  };
}

export function authorize(options) {
  const { endpoint, fields } = parameters(options);
  const verifier = randomValue();
  const state = randomValue();
  const query = new URLSearchParams({
    ...fields,
    response_type: "code",
    state,
    code_challenge: challenge(verifier),
    code_challenge_method: "S256",
  });
  return { url: endpoint + "authorize?" + query, verifier, state };
}

export async function exchange(options, code, verifier) {
  const { endpoint, fields } = parameters(options);
  const body = new URLSearchParams({
    ...fields,
    code,
    code_verifier: verifier,
    client_secret: process.env.AZURE_CLIENT_SECRET,
    grant_type: "authorization_code",
  });
  try {
    const { data } = await axios.post(endpoint + "token", body.toString(), {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      timeout: 10000,
      maxRedirects: 0,
    });
    if (typeof data?.access_token === "string" && data.access_token)
      return data;
  } catch {
    // Never pass a provider error containing the secret or code to the logger.
  }
  throw new AppError(401, "Sign-in failed. Please start again.");
}
