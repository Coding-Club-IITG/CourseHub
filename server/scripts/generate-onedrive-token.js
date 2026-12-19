// node --env-file=server/.env server/scripts/generate-onedrive-token.js
// Open the printed link as the storage owner to replace the saved refresh token

import { databaseTarget } from "../config/database-target.js";
import { randomBytes } from "node:crypto";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import axios from "axios";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { authorize, exchange } from "../services/microsoft-oauth.js";
import OneDriveCredential, {
  ONEDRIVE_CREDENTIAL_ID,
} from "../modules/onedrive/onedrive-credential.model.js";

const filename = fileURLToPath(import.meta.url);
const lifetime = 10 * 60 * 1000;

function configuration() {
  const env = process.env;
  const redirect = new URL(env.ONEDRIVE_REDIRECT_URI);
  if (
    redirect.protocol !== "http:" ||
    !["localhost", "127.0.0.1"].includes(redirect.hostname) ||
    !redirect.port ||
    redirect.pathname !== "/onedrive/consent" ||
    redirect.href !== redirect.origin + redirect.pathname ||
    redirect.href === env.REDIRECT_URI ||
    !env.AZURE_TENANT_ID ||
    !env.ONEDRIVE_OWNER_ID ||
    !env.ONEDRIVE_DRIVE_ID ||
    !env.ONEDRIVE_FOLDER_ID
  ) {
    throw new Error("Invalid consent configuration");
  }
  return {
    redirect,
    owner: env.ONEDRIVE_OWNER_ID,
    drive: env.ONEDRIVE_DRIVE_ID,
    folder: env.ONEDRIVE_FOLDER_ID,
    options: {
      tenant: env.AZURE_TENANT_ID,
      redirectUri: redirect.href,
      scope: "User.Read offline_access Files.ReadWrite",
    },
  };
}

async function saveCredential(config, code, verifier) {
  const tokens = await exchange(config.options, code, verifier);
  if (
    typeof tokens.refresh_token !== "string" ||
    !tokens.refresh_token.trim()
  ) {
    throw new Error("Missing consent");
  }

  const read = async (resource) => {
    const { data } = await axios.get(
      "https://graph.microsoft.com/v1.0/me" + resource,
      {
        headers: { Authorization: "Bearer " + tokens.access_token },
        timeout: 10000,
        maxRedirects: 0,
      },
    );
    return data;
  };
  const [owner, drive, folder] = await Promise.all([
    read("?$select=id"),
    read("/drive?$select=id,owner"),
    read(
      "/drive/items/" +
        encodeURIComponent(config.folder) +
        "?$select=id,folder,parentReference,remoteItem",
    ),
  ]);
  if (
    owner?.id !== config.owner ||
    drive?.id !== config.drive ||
    drive.owner?.user?.id !== config.owner ||
    folder?.id !== config.folder ||
    !folder.folder ||
    folder.remoteItem ||
    folder.parentReference?.driveId !== config.drive
  ) {
    throw new Error("Unexpected OneDrive account or folder");
  }
  await OneDriveCredential.updateOne(
    { _id: ONEDRIVE_CREDENTIAL_ID },
    { $set: { refreshToken: tokens.refresh_token } },
    { upsert: true, runValidators: true },
  );
}

export function requestConsent() {
  const config = configuration();
  const { redirect, options } = config;
  const { url, state, verifier } = authorize(options);
  const start = "/start/" + randomBytes(24).toString("hex");
  const binding = "driveConsent=" + randomBytes(24).toString("hex");
  const expires = Date.now() + lifetime;
  return new Promise((resolve, reject) => {
    let started = false;
    let used = false;
    const server = http.createServer(async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      if (
        req.method !== "GET" ||
        req.headers.host !== redirect.host ||
        used ||
        Date.now() >= expires
      )
        return res.writeHead(400).end();

      if (req.url === start && !started) {
        started = true;
        res.setHeader(
          "Set-Cookie",
          binding +
            "; HttpOnly; SameSite=Lax; Path=" +
            redirect.pathname +
            "; Max-Age=600",
        );
        return res.writeHead(302, { Location: url }).end();
      }
      const [pathname, query] = req.url.split("?");
      const params = new URLSearchParams(query);
      if (
        !started ||
        pathname !== redirect.pathname ||
        !req.headers.cookie?.split(/;\s*/).includes(binding) ||
        params.getAll("state").length !== 1 ||
        params.get("state") !== state
      ) {
        return res.writeHead(400).end("Invalid authorization attempt.");
      }
      used = true;
      clearTimeout(timer);
      res.setHeader(
        "Set-Cookie",
        "driveConsent=; HttpOnly; SameSite=Lax; Path=" +
          redirect.pathname +
          "; Max-Age=0",
      );
      try {
        const code = params.get("code");
        if (params.has("error") || !code || params.getAll("code").length !== 1)
          throw new Error("Consent not granted");
        await saveCredential(config, code, verifier);
        res.end("OneDrive authorization saved. You can close this tab.");
        resolve();
      } catch {
        res
          .writeHead(400)
          .end("Consent failed. Check configuration and try again.");
        reject(new Error("Consent failed"));
      } finally {
        server.close();
      }
    });
    const timer = setTimeout(() => {
      used = true;
      server.close();
      reject(new Error("Consent expired"));
    }, lifetime);
    server.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    // Listen only on loopback even when the callback uses localhost
    server.listen(Number(redirect.port), "127.0.0.1", () => {
      console.log(
        "Open this one-time link locally with the OneDrive owner account.",
      );
      console.log(redirect.origin + start);
    });
  });
}

async function main() {
  dotenv.config({ path: path.resolve(path.dirname(filename), "../.env") });
  await mongoose.connect(databaseTarget(), { serverSelectionTimeoutMS: 5000 });
  await requestConsent();
  console.log("OneDrive authorization saved.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === filename) {
  main()
    .catch(() => {
      console.error(
        "OneDrive authorization failed. Check the registered loopback URI, database, owner, drive and folder settings.",
      );
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
