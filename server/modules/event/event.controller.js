import { studentSchedule } from "./timetable.js";
import { academicTerm } from "../../config/academic.js";
import "./event.model.js";
async function GetExamDates(req, res) {
  const data = await studentSchedule(req.user, academicTerm());
  return res.set("Cache-Control", "private, no-store").json(data);
}
export default { GetExamDates };
