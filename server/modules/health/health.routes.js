import { budgetStatus } from "../../services/request-budgets.js";
import { thumbnailsConfigured } from "../../config/runtime.js";
import OneDriveCredential, {
  ONEDRIVE_CREDENTIAL_ID,
} from "../onedrive/onedrive-credential.model.js";
import { Router } from "express";

async function mongoReady(connection) {
  if (connection.readyState !== 1) return false;
  try {
    const result = await connection.db.command(
      { ping: 1 },
      { signal: AbortSignal.timeout(2000) },
    );
    return result.ok === 1;
  } catch {
    return false;
  }
}

export default function healthRoutes(connection) {
  const router = Router();
  const thumbnails = thumbnailsConfigured() ? "configured" : "unconfigured";
  let nextCheck = 0;
  let storage;
  function storageStatus() {
    // Reuse the local setup check across health probes
    if (Date.now() >= nextCheck) {
      nextCheck = Date.now() + 30000;
      storage = OneDriveCredential.exists({
        _id: ONEDRIVE_CREDENTIAL_ID,
        refreshToken: { $type: "string", $ne: "" },
      })
        .maxTimeMS(1500)
        .then(
          (record) => (record ? "configured" : "unconfigured"),
          () => "unknown",
        );
    }
    return storage;
  }

  router.get("/live", (_req, res) => {
    res.set("Cache-Control", "no-store").json({
      status: "live",
      service: "coursehub-backend",
      timestamp: new Date().toISOString(),
    });
  });

  router.get("/ready", async (_req, res) => {
    const [mongo, redis] = await Promise.all([
      mongoReady(connection),
      budgetStatus(),
    ]);
    const ready = mongo && redis !== "unavailable";
    res
      .set("Cache-Control", "no-store")
      .status(ready ? 200 : 503)
      .json({
        status: ready ? "ready" : "not_ready",
        dependencies: {
          mongo: mongo ? "ready" : "unavailable",
          redis,
          thumbnails,
          storage: mongo ? await storageStatus() : "unknown",
        },
      });
  });

  return router;
}
