import { registeredBR } from "../br/registry.js";
import AppError from "../../utils/app-error.js";
import User from "./user.model.js";

const marker =
  /^(desktop|mobile):(dashboard|browse|files|profile|br-profile)$|^desktop:br-(browse|files)$/;

export async function finishSection(req, res) {
  const { section } = req.body ?? {};
  if (
    typeof section !== "string" ||
    !marker.test(section) ||
    Object.keys(req.body).length !== 1
  )
    throw new AppError(400, "Invalid tour section");
  if (section.includes(":br-") && !(await registeredBR(req.user.email)))
    throw new AppError(403, "BR access required");
  const result = await User.updateOne(
    { _id: req.user._id, disabledAt: null },
    { $addToSet: { tours: section } },
  );
  if (!result.matchedCount) throw new AppError(401, "Sign in to continue");
  res.json({ section });
}
