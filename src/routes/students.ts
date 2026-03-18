import { Router } from "express";
import { authMiddleware, AuthRequest } from "../middleware/auth";
import { prisma } from "../prisma";
import { getUserSchoolId } from "../utils/school-context";

const router = Router();

router.get("/", authMiddleware, async (req: AuthRequest, res) => {
  try {
    const schoolId = await getUserSchoolId(req.user!.id);
    const classId = typeof req.query.classId === "string" ? req.query.classId : undefined;
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";

    const students = await prisma.student.findMany({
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
  } catch (err: any) {
    res.status(err.status || 500).json({ message: err.message || "Failed to load students" });
  }
});

router.post("/", authMiddleware, async (req: AuthRequest, res) => {
  try {
    const schoolId = await getUserSchoolId(req.user!.id);
    const { studentNumber, firstName, lastName, classId, status } = req.body;

    if (!studentNumber || !firstName || !lastName || !classId) {
      return res.status(400).json({ message: "studentNumber, firstName, lastName and classId are required" });
    }

    const schoolClass = await prisma.schoolClass.findFirst({
      where: { id: classId, schoolId },
    });

    if (!schoolClass) {
      return res.status(404).json({ message: "Class not found for this school" });
    }

    const student = await prisma.student.create({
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
  } catch (err: any) {
    res.status(err.status || 500).json({ message: err.message || "Failed to create student" });
  }
});

export default router;
