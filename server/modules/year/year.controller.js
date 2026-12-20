import { person } from "../operations/record.js";
import { addYear as createYear } from "../folder/edits.js";

export async function addYear(req, res) {
  return res.json(await createYear(req.body, person(req.user, "BR")));
}
