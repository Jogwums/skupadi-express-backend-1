"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserSchoolId = exports.getUserSchool = void 0;
const prisma_1 = require("../prisma");
const getUserSchool = async (userId) => {
    const adminLink = await prisma_1.prisma.schoolAdmin.findFirst({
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
    const ownedSchool = await prisma_1.prisma.school.findFirst({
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
exports.getUserSchool = getUserSchool;
const getUserSchoolId = async (userId) => {
    const school = await (0, exports.getUserSchool)(userId);
    return school.id;
};
exports.getUserSchoolId = getUserSchoolId;
