import express from "express";
import { addYear } from "./year.controller.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
import { isBR, manageCourse } from "../../middleware/is-br.js";

const router = express.Router();

router.post("", isAuthenticated, isBR, manageCourse, addYear);
export default router;
