import { databaseTarget } from "./database-target.js";

const guid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const supplied = (value) =>
  !!value?.trim() &&
  !/^(?:<.*>|placeholder|change[-_ ]?me)$/i.test(value.trim());

function endpoint(value, production, path) {
  try {
    const url = new URL(value);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    return (
      (url.protocol === "https:" ||
        (!production && loopback && url.protocol === "http:")) &&
      !url.username &&
      !url.password &&
      !url.hash &&
      !url.search &&
      (!path || url.pathname === path)
    );
  } catch {
    return false;
  }
}

export function invalidSettings(env = process.env) {
  const production = env.NODE_ENV === "production";
  const invalid = [];
  if (!/^[1-9]\d{0,4}$/.test(env.PORT) || Number(env.PORT) > 65535)
    invalid.push("PORT");
  try {
    databaseTarget(env);
  } catch {
    invalid.push("MONGO_URI");
  }
  for (const name of ["JWT_SECRET", "ADMIN_JWT_SECRET"]) {
    if (!supplied(env[name]) || Buffer.byteLength(env[name].trim()) < 32)
      invalid.push(name);
  }
  if (env.JWT_SECRET && env.JWT_SECRET === env.ADMIN_JWT_SECRET)
    invalid.push("distinct session secrets");
  for (const name of ["AZURE_CLIENT_ID", "AZURE_TENANT_ID"]) {
    if (!guid.test(env[name])) invalid.push(name);
  }
  for (const name of ["AZURE_CLIENT_SECRET", "ONEDRIVE_FOLDER_ID"]) {
    if (!supplied(env[name])) invalid.push(name);
  }
  if (!endpoint(env.CLIENT_URL, production, "/")) invalid.push("CLIENT_URL");
  if (!endpoint(env.REDIRECT_URI, production, "/api/auth/login/redirect"))
    invalid.push("REDIRECT_URI");
  return invalid;
}

export function thumbnailsConfigured(env = process.env) {
  return (
    supplied(env.IMAGEKIT_PRIVATE_KEY) &&
    supplied(env.IMAGEKIT_PUBLIC_KEY) &&
    endpoint(env.IMAGEKIT_URL_ENDPOINT, true)
  );
}
