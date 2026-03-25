"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.me = exports.verifySchool = exports.logout = exports.refresh = exports.login = exports.register = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const prisma_1 = require("../prisma");
const password_1 = require("../utils/password");
const client_1 = require("@prisma/client");
const JWT_SECRET = process.env.JWT_SECRET || "secret";
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "refresh_secret";
const ACCESS_EXPIRES = process.env.ACCESS_TOKEN_EXPIRES_IN || "1h";
const REFRESH_EXPIRES = process.env.REFRESH_TOKEN_EXPIRES_IN || "7d";
const ACCESS_EXPIRES_SECONDS = 3600;
const DEFAULT_SCHOOL_NAME = "School Setup In Progress";
const getRefreshTokenExpiry = () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
const splitFullName = (fullName) => {
    const names = fullName.trim().split(/\s+/);
    const firstName = names.shift() || fullName.trim();
    const lastName = names.join(" ");
    return { firstName, lastName };
};
const issueTokens = async (user) => {
    const payload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = jsonwebtoken_1.default.sign(payload, JWT_SECRET, { expiresIn: ACCESS_EXPIRES });
    const refreshToken = jsonwebtoken_1.default.sign(payload, JWT_REFRESH_SECRET, { expiresIn: REFRESH_EXPIRES });
    await prisma_1.prisma.refreshToken.create({
        data: {
            token: refreshToken,
            userId: user.id,
            expiresAt: getRefreshTokenExpiry(),
        },
    });
    return {
        accessToken,
        refreshToken,
        expiresIn: ACCESS_EXPIRES_SECONDS,
    };
};
const getPrimarySchoolLink = async (userId) => {
    // 1. Try OWNER first
    let staffLink = await prisma_1.prisma.schoolStaff.findFirst({
        where: {
            userId,
            role: client_1.SchoolStaffRole.OWNER,
            status: "ACTIVE",
        },
        include: {
            school: {
                include: { setup: true },
            },
        },
    });
    // 2. Fallback to any role
    if (!staffLink) {
        staffLink = await prisma_1.prisma.schoolStaff.findFirst({
            where: {
                userId,
                status: "ACTIVE",
            },
            include: {
                school: {
                    include: { setup: true },
                },
            },
            orderBy: { createdAt: "asc" },
        });
    }
    if (!staffLink?.school) {
        throw { status: 404, message: "No school is linked to this user" };
    }
    return staffLink.school;
};
const ensureSchoolSetup = async (schoolId) => {
    return prisma_1.prisma.schoolSetup.upsert({
        where: { schoolId },
        update: {},
        create: {
            schoolId,
            currentStep: 1,
            completed: false,
        },
    });
};
const buildNormalizedAuthPayload = async (userId, options) => {
    const user = await prisma_1.prisma.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            email: true,
            phoneNumber: true,
            role: true,
            status: true,
        },
    });
    if (!user) {
        throw { status: 401, message: "Unauthorized" };
    }
    const school = await getPrimarySchoolLink(user.id);
    const setup = school.setup || (await ensureSchoolSetup(school.id));
    const data = {
        user: {
            id: user.id,
            email: user.email,
            phoneNumber: user.phoneNumber,
            role: user.role,
            status: user.status,
            schoolId: school.id,
        },
        school: {
            id: school.id,
            name: school.name,
            status: school.status,
        },
        setup: {
            completed: setup.completed,
            currentStep: setup.currentStep,
            startedAt: setup.startedAt,
            lastSavedAt: setup.lastSavedAt,
        },
    };
    if (options?.includeTokens) {
        data.tokens = await issueTokens({
            id: user.id,
            email: user.email,
            role: user.role,
        });
    }
    return data;
};
const register = async (dto) => {
    const existingUser = await prisma_1.prisma.user.findUnique({ where: { email: dto.email } });
    if (existingUser) {
        throw { status: 409, message: "User already exists with this email" };
    }
    const { firstName, lastName } = splitFullName(dto.fullName);
    const hashedPassword = await (0, password_1.hashPassword)(dto.password);
    const createdUser = await prisma_1.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
            data: {
                email: dto.email,
                phoneNumber: dto.phoneNumber,
                password: hashedPassword,
                firstName,
                lastName,
                role: client_1.UserRole.OWNER,
                status: client_1.UserStatus.ACTIVE,
            },
        });
        const school = await tx.school.create({
            data: {
                name: DEFAULT_SCHOOL_NAME,
                email: dto.email,
                phoneNumber: dto.phoneNumber,
                streetAddress: "",
                city: "",
                state: "",
                currentSession: `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`,
                currentTerm: "FIRST",
                status: "PENDING_VERIFICATION",
                ownerId: user.id,
            },
        });
        await tx.schoolStaff.create({
            data: {
                userId: user.id,
                schoolId: school.id,
                role: client_1.SchoolStaffRole.OWNER,
                isOwner: true,
                status: client_1.UserStatus.ACTIVE,
                position: "Owner",
                permissions: [
                    "MANAGE_STUDENTS",
                    "MANAGE_INVOICES",
                    "MANAGE_PAYMENTS",
                    "VIEW_REPORTS"
                ],
            },
        });
        await tx.schoolSetup.create({
            data: {
                schoolId: school.id,
                currentStep: 1,
                completed: false,
            },
        });
        return user;
    });
    return {
        success: true,
        message: "Account created successfully",
        data: await buildNormalizedAuthPayload(createdUser.id, { includeTokens: true }),
    };
};
exports.register = register;
const login = async (identifier, password) => {
    const normalizedEmail = identifier.email?.trim().toLowerCase();
    const normalizedPhone = identifier.phone?.trim();
    if (!normalizedEmail && !normalizedPhone) {
        throw { status: 400, message: "Email or phone number is required" };
    }
    const user = await prisma_1.prisma.user.findUnique({
        where: normalizedEmail
            ? { email: normalizedEmail }
            : { phoneNumber: normalizedPhone },
        select: {
            id: true,
            email: true,
            password: true,
            role: true,
        },
    });
    if (!user) {
        throw { status: 401, message: "Invalid credentials" };
    }
    const isValidPassword = await (0, password_1.comparePassword)(password, user.password);
    if (!isValidPassword) {
        throw { status: 401, message: "Invalid credentials" };
    }
    return {
        success: true,
        message: "Login successful",
        data: await buildNormalizedAuthPayload(user.id, { includeTokens: true }),
    };
};
exports.login = login;
const refresh = async (refreshToken) => {
    try {
        const payload = jsonwebtoken_1.default.verify(refreshToken, JWT_REFRESH_SECRET);
        const stored = await prisma_1.prisma.refreshToken.findUnique({ where: { token: refreshToken } });
        if (!stored || stored.isRevoked || stored.expiresAt < new Date()) {
            throw new Error("Invalid token");
        }
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: String(payload.sub) },
            select: { id: true, email: true, role: true },
        });
        if (!user) {
            throw new Error("User not found");
        }
        await prisma_1.prisma.refreshToken.update({
            where: { id: stored.id },
            data: { isRevoked: true },
        });
        const tokens = await issueTokens(user);
        return {
            success: true,
            data: {
                accessToken: tokens.accessToken,
                expiresIn: tokens.expiresIn,
            },
        };
    }
    catch {
        throw { status: 401, message: "Invalid refresh token" };
    }
};
exports.refresh = refresh;
const logout = async (userId, refreshToken) => {
    if (refreshToken) {
        await prisma_1.prisma.refreshToken.updateMany({
            where: { token: refreshToken, userId },
            data: { isRevoked: true },
        });
    }
    else {
        await prisma_1.prisma.refreshToken.updateMany({
            where: { userId },
            data: { isRevoked: true },
        });
    }
    return {
        success: true,
        message: "Logged out",
    };
};
exports.logout = logout;
const verifySchool = async (schoolId, code) => {
    const school = await prisma_1.prisma.school.findUnique({ where: { id: schoolId } });
    if (!school) {
        throw { status: 404, message: "School not found" };
    }
    if (school.verificationCode !== code) {
        throw { status: 400, message: "Invalid code" };
    }
    const updated = await prisma_1.prisma.school.update({
        where: { id: schoolId },
        data: { status: "ACTIVE", verifiedAt: new Date(), verificationCode: null },
    });
    return {
        success: true,
        data: {
            school: {
                id: updated.id,
                name: updated.name,
                status: updated.status,
            },
        },
    };
};
exports.verifySchool = verifySchool;
const me = async (userId) => {
    return {
        success: true,
        data: await buildNormalizedAuthPayload(userId),
    };
};
exports.me = me;
