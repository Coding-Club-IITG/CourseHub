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

  router.get("/live", (_req, res) => {
    res.set("Cache-Control", "no-store").json({
      status: "live",
      service: "coursehub-backend",
      timestamp: new Date().toISOString(),
    });
  });

  router.get("/ready", async (_req, res) => {
    const ready = await mongoReady(connection);
    res
      .set("Cache-Control", "no-store")
      .status(ready ? 200 : 503)
      .json({
        status: ready ? "ready" : "not_ready",
        dependencies: { mongo: ready ? "ready" : "unavailable" },
      });
  });

  return router;
}
