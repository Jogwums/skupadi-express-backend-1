"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const prisma_1 = require("../prisma");
const school_context_1 = require("../utils/school-context");
const router = (0, express_1.Router)();
const buildInvoiceNumber = (base, index, totalCount) => {
    const fallbackBase = `INV-${Date.now()}`;
    const normalizedBase = (base || fallbackBase).trim();
    if (totalCount <= 1) {
        return normalizedBase;
    }
    return `${normalizedBase}-${String(index + 1).padStart(3, "0")}`;
};
router.get("/", auth_1.authMiddleware, async (req, res) => {
    try {
        const schoolId = await (0, school_context_1.getUserSchoolId)(req.user.id);
        const status = typeof req.query.status === "string" ? req.query.status : undefined;
        const invoices = await prisma_1.prisma.invoice.findMany({
            where: {
                schoolId,
                ...(status ? { status: status } : {}),
            },
            include: {
                student: {
                    include: {
                        class: true,
                    },
                },
                class: true,
            },
            orderBy: { createdAt: "desc" },
        });
        const summary = invoices.reduce((acc, invoice) => {
            const totalAmount = Number(invoice.totalAmount);
            acc.totalInvoices += 1;
            acc.totalAmount += totalAmount;
            if (invoice.status === "PAID") {
                acc.paidInvoices += 1;
                acc.paidAmount += totalAmount;
            }
            else {
                acc.outstandingAmount += totalAmount;
            }
            if (invoice.status === "OVERDUE") {
                acc.overdueInvoices += 1;
            }
            return acc;
        }, {
            totalInvoices: 0,
            totalAmount: 0,
            paidInvoices: 0,
            paidAmount: 0,
            outstandingAmount: 0,
            overdueInvoices: 0,
        });
        res.json({
            invoices,
            summary: {
                ...summary,
                collectionRate: summary.totalAmount > 0 ? (summary.paidAmount / summary.totalAmount) * 100 : 0,
            },
        });
    }
    catch (err) {
        res.status(err.status || 500).json({ message: err.message || "Failed to load invoices" });
    }
});
router.post("/", auth_1.authMiddleware, async (req, res) => {
    try {
        const schoolId = await (0, school_context_1.getUserSchoolId)(req.user.id);
        const { invoiceNumber, dueDate, description, paymentTerms, notes, status, selectedStudentIds, lineItems, } = req.body;
        if (!dueDate || !Array.isArray(selectedStudentIds) || selectedStudentIds.length === 0 || !Array.isArray(lineItems) || lineItems.length === 0) {
            return res.status(400).json({ message: "dueDate, selectedStudentIds and lineItems are required" });
        }
        const students = await prisma_1.prisma.student.findMany({
            where: {
                schoolId,
                id: { in: selectedStudentIds },
            },
            include: {
                class: true,
            },
            orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
        });
        if (students.length !== selectedStudentIds.length) {
            return res.status(400).json({ message: "One or more selected students are invalid for this school" });
        }
        const normalizedItems = lineItems.map((item) => {
            const quantity = Number(item?.quantity || 0);
            const unitPrice = Number(item?.unitPrice || 0);
            return {
                feeType: item?.feeType || "other",
                description: item?.description || "",
                quantity,
                unitPrice,
                total: Number((quantity * unitPrice).toFixed(2)),
                category: item?.category || null,
                classId: item?.classId || null,
                className: item?.className || null,
                structureId: item?.structureId || null,
            };
        });
        const subtotal = Number(normalizedItems.reduce((sum, item) => sum + Number(item.total || 0), 0).toFixed(2));
        const taxAmount = Number((subtotal * 0.08).toFixed(2));
        const totalAmount = Number((subtotal + taxAmount).toFixed(2));
        const invoiceStatus = status === "DRAFT" ? "DRAFT" : "PENDING";
        const createdInvoices = await prisma_1.prisma.$transaction(async (tx) => {
            const created = [];
            for (let index = 0; index < students.length; index += 1) {
                const student = students[index];
                let candidate = buildInvoiceNumber(invoiceNumber, index, students.length);
                while (await tx.invoice.findUnique({ where: { invoiceNumber: candidate } })) {
                    candidate = `${candidate}-${Math.floor(Math.random() * 1000)}`;
                }
                const invoice = await tx.invoice.create({
                    data: {
                        invoiceNumber: candidate,
                        schoolId,
                        studentId: student.id,
                        classId: student.classId,
                        status: invoiceStatus,
                        dueDate: new Date(dueDate),
                        description: description || null,
                        notes: notes || null,
                        paymentTerms: paymentTerms || null,
                        subtotal,
                        taxAmount,
                        totalAmount,
                        items: normalizedItems,
                    },
                    include: {
                        student: {
                            include: {
                                class: true,
                            },
                        },
                        class: true,
                    },
                });
                created.push(invoice);
            }
            return created;
        });
        res.status(201).json({
            invoices: createdInvoices,
            count: createdInvoices.length,
            totalAmount: Number((createdInvoices.length * totalAmount).toFixed(2)),
        });
    }
    catch (err) {
        res.status(err.status || 500).json({ message: err.message || "Failed to create invoices" });
    }
});
exports.default = router;
