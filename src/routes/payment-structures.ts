import { Router } from "express";
import { authMiddleware, AuthRequest } from "../middleware/auth";
import { prisma } from "../prisma";
import { getUserSchoolId } from "../utils/school-context";

const router = Router();

router.get("/", authMiddleware, async (req: AuthRequest, res) => {
  try {
    const schoolId = await getUserSchoolId(req.user!.id);
    const classId = typeof req.query.classId === "string" ? req.query.classId : undefined;

    const paymentStructures = await prisma.paymentStructure.findMany({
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
  } catch (err: any) {
    res.status(err.status || 500).json({ message: err.message || "Failed to load payment structures" });
  }
});

router.post("/", authMiddleware, async (req: AuthRequest, res) => {
  try {
    const schoolId = await getUserSchoolId(req.user!.id);
    const { classId, name, description, amount, frequency, category, mandatory, isActive } = req.body;

    if (!classId || !name || amount == null) {
      return res.status(400).json({ message: "classId, name and amount are required" });
    }

    const schoolClass = await prisma.schoolClass.findFirst({
      where: { id: classId, schoolId },
    });

    if (!schoolClass) {
      return res.status(404).json({ message: "Class not found for this school" });
    }

    const paymentStructure = await prisma.paymentStructure.create({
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
  } catch (err: any) {
    res.status(err.status || 500).json({ message: err.message || "Failed to create payment structure" });
  }
});

export default router;
