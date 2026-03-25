"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const prisma_1 = require("./prisma");
const client_1 = require("@prisma/client");
const bcrypt = __importStar(require("bcryptjs"));
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
async function main() {
    // =============================
    // SUPER ADMIN
    // =============================
    const pass = await bcrypt.hash("SuperAdmin123!", 10);
    await prisma_1.prisma.user.upsert({
        where: { email: "admin@skupadi.com" },
        update: {},
        create: {
            email: "admin@skupadi.com",
            phoneNumber: "+2348000000000",
            password: pass,
            firstName: "Super",
            lastName: "Admin",
            role: client_1.UserRole.SUPER_ADMIN,
        },
    });
    console.log("✅ Seeded super admin");
    // =============================
    // OPTIONAL DEMO DATA
    // =============================
    if (process.env.SEED_DEMO_DATA !== "true") {
        console.log("⏭ Skipping demo dataset");
        return;
    }
    // =============================
    // OWNER USER
    // =============================
    const ownerPass = await bcrypt.hash("SchoolOwner123!", 10);
    const owner = await prisma_1.prisma.user.upsert({
        where: { email: "owner@skupadi-demo.com" },
        update: {
            phoneNumber: "+2348011111111",
            password: ownerPass,
            firstName: "Demo",
            lastName: "Owner",
            role: client_1.UserRole.DESIGNATED_ADMIN,
            status: client_1.UserStatus.ACTIVE,
        },
        create: {
            email: "owner@skupadi-demo.com",
            phoneNumber: "+2348011111111",
            password: ownerPass,
            firstName: "Demo",
            lastName: "Owner",
            role: client_1.UserRole.DESIGNATED_ADMIN,
            status: client_1.UserStatus.ACTIVE,
        },
    });
    // =============================
    // CLEAN EXISTING SCHOOL
    // =============================
    const existingSchool = await prisma_1.prisma.school.findUnique({
        where: { email: "school@skupadi-demo.com" },
        select: { id: true },
    });
    if (existingSchool) {
        await prisma_1.prisma.school.delete({
            where: { id: existingSchool.id },
        });
    }
    // =============================
    // CREATE SCHOOL (NO ownerId ❌)
    // =============================
    const school = await prisma_1.prisma.school.create({
        data: {
            name: "Skupadi Demonstration School",
            email: "school@skupadi-demo.com",
            phoneNumber: "+2348022222222",
            streetAddress: "12 Demo Avenue",
            city: "Lagos",
            state: "Lagos",
            localGovernment: "Ikeja",
            currentSession: "2025/2026",
            currentTerm: "SECOND",
            status: "ACTIVE",
            verifiedAt: new Date(),
        },
    });
    // =============================
    // CREATE OWNER STAFF (UPSERT ✅)
    // =============================
    await prisma_1.prisma.schoolStaff.upsert({
        where: {
            userId_schoolId: {
                userId: owner.id,
                schoolId: school.id,
            },
        },
        update: {},
        create: {
            userId: owner.id,
            schoolId: school.id,
            role: client_1.SchoolStaffRole.OWNER,
            isOwner: true,
            status: client_1.UserStatus.ACTIVE,
            position: "Owner",
            permissions: [
                "MANAGE_STUDENTS",
                "MANAGE_INVOICES",
                "MANAGE_PAYMENTS",
                "VIEW_REPORTS",
                "MANAGE_SETTINGS",
            ],
        },
    });
    // =============================
    // CLASSES
    // =============================
    const classDefinitions = [
        { name: "Creche", level: "creche" },
        { name: "Nursery 1", level: "nursery" },
        { name: "Primary 1", level: "primary" },
        { name: "Primary 2", level: "primary" },
        { name: "JSS 1", level: "junior_secondary" },
        { name: "SSS 1", level: "senior_secondary" },
    ];
    const classes = [];
    for (const classDef of classDefinitions) {
        const schoolClass = await prisma_1.prisma.schoolClass.create({
            data: {
                schoolId: school.id,
                name: classDef.name,
                level: classDef.level,
            },
        });
        classes.push(schoolClass);
    }
    // =============================
    // STUDENTS
    // =============================
    const studentTemplates = [
        ["Aisha", "Bello"],
        ["Emeka", "Okafor"],
        ["Grace", "Ojo"],
        ["David", "Johnson"],
        ["Fatima", "Hassan"],
        ["Daniel", "Adebayo"],
        ["Precious", "Nnamdi"],
        ["Samuel", "Ola"],
        ["Mary", "Ifeanyi"],
        ["Chioma", "Eze"],
    ];
    let counter = 1;
    const students = [];
    for (const schoolClass of classes) {
        for (let i = 0; i < 5; i++) {
            const template = studentTemplates[(counter - 1) % studentTemplates.length];
            const student = await prisma_1.prisma.student.create({
                data: {
                    schoolId: school.id,
                    classId: schoolClass.id,
                    studentNumber: `STD-${String(counter).padStart(4, "0")}`,
                    firstName: template[0],
                    lastName: `${template[1]} ${counter}`,
                    status: "ACTIVE",
                },
            });
            students.push({ ...student, classLevel: schoolClass.level });
            counter++;
        }
    }
    // =============================
    // INVOICES
    // =============================
    for (let i = 0; i < students.length; i++) {
        const student = students[i];
        const amount = student.classLevel === "creche"
            ? 35000
            : student.classLevel === "nursery"
                ? 50000
                : student.classLevel === "primary"
                    ? 70000
                    : student.classLevel === "junior_secondary"
                        ? 95000
                        : 120000;
        const subtotal = amount + 5000;
        const taxAmount = subtotal * 0.08;
        await prisma_1.prisma.invoice.create({
            data: {
                invoiceNumber: `DEMO-INV-${String(i + 1).padStart(4, "0")}`,
                schoolId: school.id,
                studentId: student.id,
                classId: student.classId,
                status: "PENDING",
                issueDate: new Date(),
                dueDate: new Date(),
                subtotal,
                taxAmount,
                totalAmount: subtotal + taxAmount,
                items: [
                    { description: "School Fees", amount },
                    { description: "Admin Fee", amount: 5000 },
                ],
            },
        });
    }
    console.log("🎉 Demo data seeded successfully");
}
main()
    .catch(console.error)
    .finally(() => prisma_1.prisma.$disconnect());
