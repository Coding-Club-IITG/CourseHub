import express from "express";
import { addYear, deleteYear } from "./year.controller.js";
import isAuthenticated from "../../middleware/is-authenticated.js";
import { isBR } from "../../middleware/is-br.js";

const router = express.Router();

router.post("", isAuthenticated, isBR, addYear);
router.delete("/delete", isAuthenticated, isBR, deleteYear);

export default router;
