import { prisma } from "./prisma";
import * as bcrypt from "bcryptjs";
import dotenv from "dotenv";

dotenv.config();

async function main(){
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
      role: "SUPER_ADMIN",
    }
  });
  console.log("Seeded super admin");

  if (process.env.SEED_DEMO_DATA !== "true") {
    console.log("Skipping demo school dataset. Set SEED_DEMO_DATA=true to add dashboard and invoice demo records.");
    return;
  }

  const ownerPass = await bcrypt.hash("SchoolOwner123!", 10);
  const owner = await prisma.user.upsert({
    where: { email: "owner@skupadi-demo.com" },
    update: {
      phoneNumber: "+2348011111111",
      password: ownerPass,
      firstName: "Demo",
      lastName: "Owner",
      role: "SCHOOL_ADMIN",
      status: "ACTIVE",
    },
    create: {
      email: "owner@skupadi-demo.com",
      phoneNumber: "+2348011111111",
      password: ownerPass,
      firstName: "Demo",
      lastName: "Owner",
      role: "SCHOOL_ADMIN",
      status: "ACTIVE",
    }
  });

  const existingSchool = await prisma.school.findUnique({
    where: { email: "school@skupadi-demo.com" },
    select: { id: true }
  });

  if (existingSchool) {
    await prisma.school.delete({
      where: { id: existingSchool.id }
    });
  }

  await prisma.schoolAdmin.deleteMany({
    where: { userId: owner.id }
  });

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
      ownerId: owner.id,
    }
  });

  await prisma.schoolAdmin.create({
    data: {
      userId: owner.id,
      schoolId: school.id,
      position: "Owner",
      permissions: [
        "MANAGE_STUDENTS",
        "MANAGE_INVOICES",
        "MANAGE_PAYMENTS",
        "VIEW_REPORTS",
        "MANAGE_SETTINGS"
      ]
    }
  });

  const classDefinitions = [
    { name: "Creche", level: "creche" },
    { name: "Nursery 1", level: "nursery" },
    { name: "Primary 1", level: "primary" },
    { name: "Primary 2", level: "primary" },
    { name: "JSS 1", level: "junior_secondary" },
    { name: "SSS 1", level: "senior_secondary" }
  ];

  const classes = [];
  for (const classDef of classDefinitions) {
    const schoolClass = await prisma.schoolClass.create({
      data: {
        schoolId: school.id,
        name: classDef.name,
        level: classDef.level
      }
    });
    classes.push(schoolClass);
  }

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
    ["Chioma", "Eze"]
  ];

  let studentCounter = 1;
  const students = [];

  for (const schoolClass of classes) {
    for (let i = 0; i < 5; i += 1) {
      const template = studentTemplates[(studentCounter - 1) % studentTemplates.length];
      const student = await prisma.student.create({
        data: {
          schoolId: school.id,
          classId: schoolClass.id,
          studentNumber: `STD-${String(studentCounter).padStart(4, "0")}`,
          firstName: template[0],
          lastName: `${template[1]} ${studentCounter}`,
          status: "ACTIVE"
        }
      });
      students.push({ ...student, className: schoolClass.name, classLevel: schoolClass.level });
      studentCounter += 1;
    }
  }

  const feeTemplatesByLevel: Record<string, Array<{ name: string; amount: number; mandatory: boolean; category: string }>> = {
    creche: [
      { name: "Care Fee", amount: 35000, mandatory: true, category: "academic" },
      { name: "Meal Plan", amount: 12000, mandatory: false, category: "welfare" }
    ],
    nursery: [
      { name: "Tuition Fee", amount: 50000, mandatory: true, category: "academic" },
      { name: "Learning Materials", amount: 15000, mandatory: true, category: "academic" },
      { name: "School Bus", amount: 18000, mandatory: false, category: "transportation" }
    ],
    primary: [
      { name: "Tuition Fee", amount: 70000, mandatory: true, category: "academic" },
      { name: "Examination Fee", amount: 12000, mandatory: true, category: "academic" },
      { name: "School Bus", amount: 22000, mandatory: false, category: "transportation" }
    ],
    junior_secondary: [
      { name: "Tuition Fee", amount: 95000, mandatory: true, category: "academic" },
      { name: "Laboratory Fee", amount: 18000, mandatory: true, category: "academic" },
      { name: "ICT Fee", amount: 15000, mandatory: true, category: "technology" }
    ],
    senior_secondary: [
      { name: "Tuition Fee", amount: 120000, mandatory: true, category: "academic" },
      { name: "Laboratory Fee", amount: 25000, mandatory: true, category: "academic" },
      { name: "Exam Prep Levy", amount: 20000, mandatory: true, category: "academic" }
    ]
  };

  for (const schoolClass of classes) {
    const feeTemplates = feeTemplatesByLevel[schoolClass.level || "primary"] || feeTemplatesByLevel.primary;
    for (const fee of feeTemplates) {
      await prisma.paymentStructure.create({
        data: {
          schoolId: school.id,
          classId: schoolClass.id,
          name: fee.name,
          description: `${fee.name} for ${schoolClass.name}`,
          amount: fee.amount,
          frequency: "termly",
          category: fee.category,
          mandatory: fee.mandatory,
          isActive: true
        }
      });
    }
  }

  const now = new Date();
  const makeDate = (monthOffset: number, day: number) =>
    new Date(now.getFullYear(), now.getMonth() + monthOffset, day, 9, 0, 0, 0);

  for (let index = 0; index < students.length; index += 1) {
    const student = students[index];
    const issueDate = makeDate(-6 + (index % 7), 5 + (index % 10));
    const dueDate = new Date(issueDate);
    dueDate.setDate(issueDate.getDate() + 21);

    const statusCycle = index % 4;
    const status =
      statusCycle === 0 ? "PAID" :
      statusCycle === 1 ? "PENDING" :
      statusCycle === 2 ? "OVERDUE" : "PENDING";

    const lineItems = [
      {
        feeType: "tuition",
        description: `School fees for ${student.className}`,
        quantity: 1,
        unitPrice:
          student.classLevel === "creche" ? 35000 :
          student.classLevel === "nursery" ? 50000 :
          student.classLevel === "primary" ? 70000 :
          student.classLevel === "junior_secondary" ? 95000 : 120000,
        total:
          student.classLevel === "creche" ? 35000 :
          student.classLevel === "nursery" ? 50000 :
          student.classLevel === "primary" ? 70000 :
          student.classLevel === "junior_secondary" ? 95000 : 120000,
      },
      {
        feeType: "service",
        description: "Administrative levy",
        quantity: 1,
        unitPrice: 5000,
        total: 5000,
      }
    ];

    const subtotal = lineItems.reduce((sum, item) => sum + item.total, 0);
    const taxAmount = Number((subtotal * 0.08).toFixed(2));
    const totalAmount = subtotal + taxAmount;

    await prisma.invoice.create({
      data: {
        invoiceNumber: `DEMO-INV-${String(index + 1).padStart(4, "0")}`,
        schoolId: school.id,
        studentId: student.id,
        classId: student.classId,
        status,
        issueDate,
        dueDate,
        description: `Term invoice for ${student.firstName} ${student.lastName}`,
        notes: status === "OVERDUE" ? "Requires follow-up" : null,
        paymentTerms: "21",
        subtotal,
        taxAmount,
        totalAmount,
        items: lineItems
      }
    });
  }

  console.log(`Seeded demo school: ${school.name}`);
  console.log(`Seeded ${classes.length} classes, ${students.length} students, and ${students.length} invoices`);
}

main().catch(e => {
  console.error(e);
  process.exit(1);
}).finally(async ()=> { await prisma.$disconnect(); });
