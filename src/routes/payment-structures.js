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
        const classId = typeof req.query.classId === "string" ? req.query.classId : undefined;
        const paymentStructures = await prisma_1.prisma.paymentStructure.findMany({
            where: {
                schoolId,
                ...(classId ? { classId } : {}),
                isActive: true,
            },
            include: {
                class: true,
            },
            orderBy: [{ classId: "asc" }, { name: "asc" }],
        });
        res.json({ paymentStructures });
    }
    catch (err) {
        res.status(err.status || 500).json({ message: err.message || "Failed to load payment structures" });
    }
});
router.post("/", auth_1.authMiddleware, async (req, res) => {
    try {
        const schoolId = await (0, school_context_1.getUserSchoolId)(req.user.id);
        const { classId, name, description, amount, frequency, category, mandatory, isActive } = req.body;
        if (!classId || !name || amount == null) {
            return res.status(400).json({ message: "classId, name and amount are required" });
        }
        const schoolClass = await prisma_1.prisma.schoolClass.findFirst({
            where: { id: classId, schoolId },
        });
        if (!schoolClass) {
            return res.status(404).json({ message: "Class not found for this school" });
        }
        const paymentStructure = await prisma_1.prisma.paymentStructure.create({
            data: {
                schoolId,
                classId,
                name,
                description: description || null,
                amount,
                frequency: frequency || "termly",
                category: category || "other",
                mandatory: mandatory !== false,
                isActive: isActive !== false,
            },
            include: {
                class: true,
            },
        });
        res.status(201).json({ paymentStructure });
    }
    catch (err) {
        res.status(err.status || 500).json({ message: err.message || "Failed to create payment structure" });
    }
});
exports.default = router;
