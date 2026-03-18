import { Router } from "express";
import { authMiddleware, AuthRequest } from "../middleware/auth";
import { prisma } from "../prisma";
import { getUserSchoolId } from "../utils/school-context";

const router = Router();

router.get("/", authMiddleware, async (req: AuthRequest, res) => {
  try {
    const schoolId = await getUserSchoolId(req.user!.id);
    const classes = await prisma.schoolClass.findMany({
      where: { schoolId },
      orderBy: { name: "asc" },
    });

    res.json({ classes });
  } catch (err: any) {
    res.status(err.status || 500).json({ message: err.message || "Failed to load classes" });
  }
});

router.post("/", authMiddleware, async (req: AuthRequest, res) => {
  try {
    const schoolId = await getUserSchoolId(req.user!.id);
    const { name, level } = req.body;

    if (!name) {
      return res.status(400).json({ message: "Class name is required" });
    }

    const schoolClass = await prisma.schoolClass.create({
      data: {
        schoolId,
        name,
        level: level || null,
      },
    });

    res.status(201).json({ class: schoolClass });
  } catch (err: any) {
    res.status(err.status || 500).json({ message: err.message || "Failed to create class" });
  }
});

export default router;
