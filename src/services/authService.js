"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.me = exports.verifySchool = exports.logout = exports.refresh = exports.login = exports.submitOwnerInfo = exports.registerSchoolBasic = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const prisma_1 = require("../prisma");
const password_1 = require("../utils/password");
const generate_code_1 = require("../utils/generate-code");
const JWT_SECRET = process.env.JWT_SECRET || "secret";
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "refresh_secret";
const ACCESS_EXPIRES = process.env.ACCESS_TOKEN_EXPIRES_IN || "15m";
const REFRESH_EXPIRES = process.env.REFRESH_TOKEN_EXPIRES_IN || "7d";
const registerSchoolBasic = async (dto) => {
    // 1. Prevent duplicate schools
    const existing = await prisma_1.prisma.school.findUnique({
        where: { email: dto.schoolEmail }
    });
    if (existing) {
        throw { status: 409, message: "School email already exists" };
    }
    // 2. Generate verification code
    const code = (0, generate_code_1.generateVerificationCode)();
    // 3. Create school WITHOUT owner
    const school = await prisma_1.prisma.school.create({
        data: {
            name: dto.schoolName,
            email: dto.schoolEmail,
            phoneNumber: dto.schoolPhone,
            state: dto.state,
            city: dto.city,
            streetAddress: dto.street,
            localGovernment: dto.lga || null,
            currentSession: "2024/2025",
            currentTerm: "FIRST",
            status: "INCOMPLETE",
            verificationCode: code
            // ownerId intentionally omitted
        }
    });
    // 4. Return minimal onboarding payload
    return {
        status: "PENDING_OWNER_INFO",
        schoolId: school.id,
        message: "Basic school information saved",
    };
};
exports.registerSchoolBasic = registerSchoolBasic;
const submitOwnerInfo = async (dto) => {
    const school = await prisma_1.prisma.school.findUnique({ where: { id: dto.schoolId } });
    if (!school)
        throw { status: 404, message: "School not found" };
    const existingUser = await prisma_1.prisma.user.findUnique({ where: { email: dto.email } });
    if (existingUser)
        throw { status: 409, message: "User already exists with this email" };
    const hashed = await (0, password_1.hashPassword)(dto.password);
    const names = dto.fullName.trim().split(" ");
    const firstName = names.shift() || dto.fullName;
    const lastName = names.join(" ") || "";
    const result = await prisma_1.prisma.$transaction(async (tx) => {
        // create user (owner/admin)
        const user = await tx.user.create({
            data: {
                email: dto.email,
                phoneNumber: dto.phone,
                password: hashed,
                firstName,
                lastName,
                role: "SCHOOL_ADMIN"
            }
        });
        // link user as owner of the school (update school.ownerId)
        await tx.school.update({
            where: { id: dto.schoolId },
            data: {
                ownerId: user.id,
                status: "PENDING_VERIFICATION"
            }
        });
        // create schoolAdmin record
        await tx.schoolAdmin.create({
            data: {
                userId: user.id,
                schoolId: dto.schoolId,
                position: "Owner",
                permissions: ["MANAGE_STUDENTS", "MANAGE_INVOICES", "MANAGE_PAYMENTS", "VIEW_REPORTS"]
            }
        });
        // create owner info if provided
        if (dto.bvn) {
            await tx.ownerInfo.create({
                data: {
                    userId: user.id,
                    bvn: dto.bvn,
                    bankName: dto.bankName,
                    accountNumber: dto.accountNumber,
                }
            });
        }
        return user;
    });
    // generate tokens and save refresh token
    const payload = { sub: result.id, email: result.email, role: result.role };
    const accessToken = jsonwebtoken_1.default.sign(payload, JWT_SECRET, { expiresIn: ACCESS_EXPIRES });
    const refreshToken = jsonwebtoken_1.default.sign(payload, JWT_REFRESH_SECRET, { expiresIn: REFRESH_EXPIRES });
    await prisma_1.prisma.refreshToken.create({
        data: {
            token: refreshToken,
            userId: result.id,
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        }
    });
    return {
        message: "Owner info saved and admin account created",
        user: {
            id: result.id,
            email: result.email,
            firstName: result.firstName,
            lastName: result.lastName,
            role: result.role,
        },
        tokens: { accessToken, refreshToken }
    };
};
exports.submitOwnerInfo = submitOwnerInfo;
const login = async (email, password) => {
    const user = await prisma_1.prisma.user.findUnique({ where: { email } });
    if (!user)
        throw { status: 401, message: "Invalid credentials" };
    const ok = await (0, password_1.comparePassword)(password, user.password);
    if (!ok)
        throw { status: 401, message: "Invalid credentials" };
    // update lastLoginAt if you have that field
    // generate tokens
    const payload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = jsonwebtoken_1.default.sign(payload, JWT_SECRET, { expiresIn: ACCESS_EXPIRES });
    const refreshToken = jsonwebtoken_1.default.sign(payload, JWT_REFRESH_SECRET, { expiresIn: REFRESH_EXPIRES });
    await prisma_1.prisma.refreshToken.create({
        data: { token: refreshToken, userId: user.id, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) }
    });
    return {
        user: {
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            role: user.role,
        },
        tokens: { accessToken, refreshToken }
    };
};
exports.login = login;
const refresh = async (refreshToken) => {
    try {
        const payload = jsonwebtoken_1.default.verify(refreshToken, JWT_REFRESH_SECRET);
        // check DB
        const stored = await prisma_1.prisma.refreshToken.findUnique({ where: { token: refreshToken } });
        if (!stored || stored.isRevoked || stored.expiresAt < new Date())
            throw { status: 401, message: "Invalid token" };
        const user = await prisma_1.prisma.user.findUnique({ where: { id: payload.sub } });
        if (!user)
            throw { status: 401, message: "User not found" };
        // revoke old token & issue new refresh + access
        await prisma_1.prisma.refreshToken.update({ where: { id: stored.id }, data: { isRevoked: true } });
        const newPayload = { sub: user.id, email: user.email, role: user.role };
        const accessToken = jsonwebtoken_1.default.sign(newPayload, JWT_SECRET, { expiresIn: ACCESS_EXPIRES });
        const newRefresh = jsonwebtoken_1.default.sign(newPayload, JWT_REFRESH_SECRET, { expiresIn: REFRESH_EXPIRES });
        await prisma_1.prisma.refreshToken.create({
            data: { token: newRefresh, userId: user.id, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) }
        });
        return { accessToken, refreshToken: newRefresh };
    }
    catch (err) {
        throw { status: 401, message: "Invalid refresh token" };
    }
};
exports.refresh = refresh;
const logout = async (userId, refreshToken) => {
    if (refreshToken) {
        await prisma_1.prisma.refreshToken.updateMany({ where: { token: refreshToken, userId }, data: { isRevoked: true } });
    }
    else {
        await prisma_1.prisma.refreshToken.updateMany({ where: { userId }, data: { isRevoked: true } });
    }
    return { message: "Logged out" };
};
exports.logout = logout;
const verifySchool = async (schoolId, code) => {
    const school = await prisma_1.prisma.school.findUnique({ where: { id: schoolId } });
    if (!school)
        throw { status: 404, message: "School not found" };
    if (school.verificationCode !== code)
        throw { status: 400, message: "Invalid code" };
    const updated = await prisma_1.prisma.school.update({
        where: { id: schoolId },
        data: { status: "ACTIVE", verifiedAt: new Date(), verificationCode: null }
    });
    return { school: { id: updated.id, name: updated.name, status: updated.status } };
};
exports.verifySchool = verifySchool;
const me = async (userId) => {
    const user = await prisma_1.prisma.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            role: true,
        },
    });
    if (!user)
        throw { status: 401, message: "Unauthorized" };
    return user;
};
exports.me = me;
