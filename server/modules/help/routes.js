import { Router } from "express";
import { authenticate } from "../../middleware/is-authenticated.js";
import isAdmin from "../../middleware/is-admin.js";
import { budget, limited } from "../../middleware/request-limits.js";
import { privateResponse, requireInput, sameAccount } from "./input.js";
import { lookup, locationInput } from "./reference.js";
import { pendingCount } from "./models.js";
import { listRequests, detail, submit } from "./requests.js";

function routes(admin) {
  const router = Router();
  router.use(privateResponse, admin ? isAdmin : authenticate("_id"));
  if (!admin) router.use(sameAccount);
  const account = (req) => String((req.admin ?? req.user)._id);
  const scope = admin ? "adminHelp" : "studentHelp";
  const writes = budget(scope + "Writes", account, admin ? 90 : 15, 6);
  const reads = budget(scope + "Reads", account, 120, 8);
  router.post("/requests/list", limited(listRequests, reads));
  router.post("/requests/detail", limited(detail, reads));
  router.post("/requests/reply", limited(submit("reply"), writes));
  router.post("/requests/resolve", limited(submit("resolve"), writes));
  if (admin)
    router.get("/count", async (req, res) =>
      res.json({ count: await pendingCount() }),
    );
  else {
    router.post("/requests", limited(submit("create"), writes));
    router.post(
      "/folders",
      limited(async (req, res) => {
        const result = await lookup(locationInput(req.body), true);
        requireInput(result, "This course or folder is no longer available.");
        res.json(result);
      }, reads),
    );
  }
  return router;
}
export const studentHelp = routes(false);
export const adminHelp = routes(true);
