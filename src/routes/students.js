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
        const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
        const students = await prisma_1.prisma.student.findMany({
            where: {
                schoolId,
                ...(classId ? { classId } : {}),
                ...(search
                    ? {
                        OR: [
                            { firstName: { contains: search, mode: "insensitive" } },
                            { lastName: { contains: search, mode: "insensitive" } },
                            { studentNumber: { contains: search, mode: "insensitive" } },
                        ],
                    }
                    : {}),
            },
            include: {
                class: true,
            },
            orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
        });
        res.json({ students });
    }
    catch (err) {
        res.status(err.status || 500).json({ message: err.message || "Failed to load students" });
    }
});
router.post("/", auth_1.authMiddleware, async (req, res) => {
    try {
        const schoolId = await (0, school_context_1.getUserSchoolId)(req.user.id);
        const { studentNumber, firstName, lastName, classId, status } = req.body;
        if (!studentNumber || !firstName || !lastName || !classId) {
            return res.status(400).json({ message: "studentNumber, firstName, lastName and classId are required" });
        }
        const schoolClass = await prisma_1.prisma.schoolClass.findFirst({
            where: { id: classId, schoolId },
        });
        if (!schoolClass) {
            return res.status(404).json({ message: "Class not found for this school" });
        }
        const student = await prisma_1.prisma.student.create({
            data: {
                schoolId,
                classId,
                studentNumber,
                firstName,
                lastName,
                status: status || "ACTIVE",
            },
            include: {
                class: true,
            },
        });
        res.status(201).json({ student });
    }
    catch (err) {
        res.status(err.status || 500).json({ message: err.message || "Failed to create student" });
    }
});
exports.default = router;
