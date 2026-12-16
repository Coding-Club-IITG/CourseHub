import { Router } from "express";
import catchAsync from "../../utils/catch-async.js";
import SearchResult from "./search.model.js";
import CourseModel from "../course/course.model.js";

const router = Router();

router.post(
    "/",
    catchAsync(async (req, res, next) => {
        let { words } = req.body;
        const searchWords = words.map((w) => w.toLowerCase());
        const allCourses = await CourseModel.find().select("code name");

        const payload = allCourses
            .map((course) => {
                const matchCount = searchWords.reduce((acc, word) => {
                    if (
                        course.code.toLowerCase().includes(word) ||
                        course.name.toLowerCase().includes(word)
                    ) {
                        return acc + 1;
                    }
                    return acc;
                }, 0);
                return { code: course.code, name: course.name, matchCount };
            })
            .filter((course) => course.matchCount > 0)
            .sort((a, b) => b.matchCount - a.matchCount);

        return res.status(200).json({ found: payload.length > 0, results: payload });
    })
);

router.post(
    "/feed",
    catchAsync(async (req, res, next) => {
        const { name, code } = req.body;
        const savedDocument = await SearchResult.create({
            name: name.toLowerCase(),
            code: code.toLowerCase(),
        });
        res.json(savedDocument);
    })
);

router.get(
    "/available",
    catchAsync(async (req, res, next) => {
        const availableCourses = await SearchResult.find({ isAvailable: true });
        return res.json(availableCourses);
    })
);

router.post(
    "/isavailable",
    catchAsync(async (req, res, next) => {
        const { code } = req.body;
        const course = await SearchResult.findOne({ code: code?.toLowerCase() });
        if (!course) return res.json({ isAvailable: false });
        return res.json({ isAvailable: course.isAvailable });
    })
);

export default router;
