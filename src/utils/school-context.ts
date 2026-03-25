import { prisma } from "../prisma";

export const getUserSchool = async (userId: string) => {
  const adminLink = await prisma.schoolAdmin.findFirst({
    where: { userId },
    include: {
      school: {
        include: {
          setup: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  if (adminLink?.school) {
    return adminLink.school;
  }

  const ownedSchool = await prisma.school.findFirst({
    where: { ownerId: userId },
    include: {
      setup: true,
    },
    orderBy: { createdAt: "asc" },
  });

  if (!ownedSchool) {
    throw { status: 404, message: "No school is linked to this user" };
  }

  return ownedSchool;
};

export const getUserSchoolId = async (userId: string) => {
  const school = await getUserSchool(userId);
  return school.id;
};
