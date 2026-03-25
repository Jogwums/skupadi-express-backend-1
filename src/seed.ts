import { prisma } from "./prisma";
import {
  SchoolStaffRole,
  UserRole,
  UserStatus,
} from "@prisma/client";
import * as bcrypt from "bcryptjs";
import dotenv from "dotenv";

dotenv.config();

async function main() {
  // =============================
  // SUPER ADMIN
  // =============================
  const pass = await bcrypt.hash("SuperAdmin123!", 10);

  await prisma.user.upsert({
    where: { email: "admin@skupadi.com" },
    update: {},
    create: {
      email: "admin@skupadi.com",
      phoneNumber: "+2348000000000",
      password: pass,
      firstName: "Super",
      lastName: "Admin",
      role: UserRole.SUPER_ADMIN,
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

  const owner = await prisma.user.upsert({
    where: { email: "owner@skupadi-demo.com" },
    update: {
      phoneNumber: "+2348011111111",
      password: ownerPass,
      firstName: "Demo",
      lastName: "Owner",
      role: UserRole.DESIGNATED_ADMIN,
      status: UserStatus.ACTIVE,
    },
    create: {
      email: "owner@skupadi-demo.com",
      phoneNumber: "+2348011111111",
      password: ownerPass,
      firstName: "Demo",
      lastName: "Owner",
      role: UserRole.DESIGNATED_ADMIN,
      status: UserStatus.ACTIVE,
    },
  });

  // =============================
  // CLEAN EXISTING SCHOOL
  // =============================
  const existingSchool = await prisma.school.findUnique({
    where: { email: "school@skupadi-demo.com" },
    select: { id: true },
  });

  if (existingSchool) {
    await prisma.school.delete({
      where: { id: existingSchool.id },
    });
  }

  // =============================
  // CREATE SCHOOL (NO ownerId ❌)
  // =============================
  const school = await prisma.school.create({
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
  await prisma.schoolStaff.upsert({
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
      role: SchoolStaffRole.OWNER,
      isOwner: true,
      status: UserStatus.ACTIVE,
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
    const schoolClass = await prisma.schoolClass.create({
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
  const students: any[] = [];

  for (const schoolClass of classes) {
    for (let i = 0; i < 5; i++) {
      const template =
        studentTemplates[(counter - 1) % studentTemplates.length];

      const student = await prisma.student.create({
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

    const amount =
      student.classLevel === "creche"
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

    await prisma.invoice.create({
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
  .finally(() => prisma.$disconnect());