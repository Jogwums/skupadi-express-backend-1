"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const prisma_1 = require("../prisma");
const school_context_1 = require("../utils/school-context");
const router = (0, express_1.Router)();
router.get("/", auth_1.authMiddleware, async (req, res) => {
    try {
        const schoolId = await (0, school_context_1.getUserSchoolId)(req.user.id);
        const classes = await prisma_1.prisma.schoolClass.findMany({
            where: { schoolId },
            orderBy: { name: "asc" },
        });
        res.json({ classes });
    }
    catch (err) {
        res.status(err.status || 500).json({ message: err.message || "Failed to load classes" });
    }
});
router.post("/", auth_1.authMiddleware, async (req, res) => {
    try {
        const schoolId = await (0, school_context_1.getUserSchoolId)(req.user.id);
        const { name, level } = req.body;
        if (!name) {
            return res.status(400).json({ message: "Class name is required" });
        }
        const schoolClass = await prisma_1.prisma.schoolClass.create({
            data: {
                schoolId,
                name,
                level: level || null,
            },
        });
        res.status(201).json({ class: schoolClass });
    }
    catch (err) {
        res.status(err.status || 500).json({ message: err.message || "Failed to create class" });
    }
});
exports.default = router;
