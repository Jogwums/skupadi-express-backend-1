"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.completeSetup = exports.saveSetupUpload = exports.saveSetupStep = exports.getSetup = void 0;
const promises_1 = __importDefault(require("fs/promises"));
const path_1 = __importDefault(require("path"));
const prisma_1 = require("../prisma");
const school_context_1 = require("../utils/school-context");
const SETUP_KEYS = ["schoolInfo", "schoolProfile", "verification", "adminProfile", "security"];
const STEP_KEY_MAP = {
    1: "schoolInfo",
    2: "schoolProfile",
    3: "verification",
    4: "adminProfile",
    5: "security",
};
const isRecord = (value) => {
    return typeof value === "object" && value !== null && !Array.isArray(value);
};
const ensureSetup = async (schoolId) => {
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
const normalizeSetupResponse = (setup) => ({
    schoolId: setup.schoolId,
    currentStep: setup.currentStep,
    completed: setup.completed,
    startedAt: setup.startedAt,
    lastSavedAt: setup.lastSavedAt,
    completedAt: setup.completedAt,
    schoolInfo: setup.schoolInfo,
    schoolProfile: setup.schoolProfile,
    verification: setup.verification,
    adminProfile: setup.adminProfile,
    security: setup.security,
});
const validateSchoolInfo = (data) => {
    if (!isRecord(data)) {
        throw { status: 422, message: "schoolInfo must be an object" };
    }
    const requiredFields = ["schoolName", "schoolEmail", "schoolPhone", "streetAddress", "city", "state"];
    for (const field of requiredFields) {
        if (typeof data[field] !== "string" || !data[field].trim()) {
            throw { status: 422, message: `${field} is required` };
        }
    }
};
const validateSchoolProfile = (data) => {
    if (!isRecord(data)) {
        throw { status: 422, message: "schoolProfile must be an object" };
    }
    const requiredStringFields = ["schoolType", "studentCapacity", "ownershipStructure"];
    for (const field of requiredStringFields) {
        if (typeof data[field] !== "string" || !data[field].trim()) {
            throw { status: 422, message: `${field} is required` };
        }
    }
    if (typeof data.yearEstablished !== "number") {
        throw { status: 422, message: "yearEstablished is required" };
    }
};
const validateVerification = (data) => {
    if (!isRecord(data)) {
        throw { status: 422, message: "verification must be an object" };
    }
};
const validateAdminProfile = (data) => {
    if (!isRecord(data)) {
        throw { status: 422, message: "adminProfile must be an object" };
    }
};
const validateSecurity = (data) => {
    if (!isRecord(data)) {
        throw { status: 422, message: "security must be an object" };
    }
    if (typeof data.passwordSet !== "boolean") {
        throw { status: 422, message: "security.passwordSet is required" };
    }
};
const validateSetupPayload = (key, data) => {
    switch (key) {
        case "schoolInfo":
            return validateSchoolInfo(data);
        case "schoolProfile":
            return validateSchoolProfile(data);
        case "verification":
            return validateVerification(data);
        case "adminProfile":
            return validateAdminProfile(data);
        case "security":
            return validateSecurity(data);
    }
};
const getSetup = async (userId) => {
    const school = await (0, school_context_1.getUserSchool)(userId);
    const setup = school.setup || (await ensureSetup(school.id));
    return {
        success: true,
        data: normalizeSetupResponse({
            schoolId: setup.schoolId,
            currentStep: setup.currentStep,
            completed: setup.completed,
            startedAt: setup.startedAt,
            lastSavedAt: setup.lastSavedAt,
            completedAt: setup.completedAt,
            schoolInfo: setup.schoolInfo,
            schoolProfile: setup.schoolProfile,
            verification: setup.verification,
            adminProfile: setup.adminProfile,
            security: setup.security,
        }),
    };
};
exports.getSetup = getSetup;
const saveSetupStep = async (userId, payload) => {
    if (payload.step < 1 || payload.step > 6) {
        throw { status: 422, message: "step must be between 1 and 6" };
    }
    if (!SETUP_KEYS.includes(payload.key)) {
        throw { status: 422, message: "Invalid setup key" };
    }
    const expectedKey = STEP_KEY_MAP[payload.step];
    if (expectedKey && expectedKey !== payload.key) {
        throw { status: 422, message: `step ${payload.step} must use key ${expectedKey}` };
    }
    validateSetupPayload(payload.key, payload.data);
    const school = await (0, school_context_1.getUserSchool)(userId);
    const setup = school.setup || (await ensureSetup(school.id));
    const currentStep = Math.max(setup.currentStep, Math.min(payload.step + 1, 6));
    const updated = await prisma_1.prisma.schoolSetup.update({
        where: { schoolId: school.id },
        data: {
            [payload.key]: payload.data,
            currentStep,
        },
    });
    return {
        success: true,
        message: "Setup step saved",
        data: {
            schoolId: updated.schoolId,
            currentStep: updated.currentStep,
            completed: updated.completed,
            lastSavedAt: updated.lastSavedAt,
        },
    };
};
exports.saveSetupStep = saveSetupStep;
const saveSetupUpload = async (userId, fileType, fileName, fileBuffer) => {
    const school = await (0, school_context_1.getUserSchool)(userId);
    const setup = school.setup || (await ensureSetup(school.id));
    const uploadsDir = path_1.default.join(process.cwd(), "uploads", "school-setup", school.id);
    const safeFileName = `${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const filePath = path_1.default.join(uploadsDir, safeFileName);
    const fileUrl = `/uploads/school-setup/${school.id}/${safeFileName}`;
    await promises_1.default.mkdir(uploadsDir, { recursive: true });
    await promises_1.default.writeFile(filePath, fileBuffer);
    const updateData = {};
    if (fileType === "schoolLogo") {
        updateData.schoolInfo = {
            ...(isRecord(setup.schoolInfo) ? setup.schoolInfo : {}),
            schoolLogoUrl: fileUrl,
        };
    }
    if (fileType === "cacCertificate") {
        updateData.verification = {
            ...(isRecord(setup.verification) ? setup.verification : {}),
            cacCertificateUrl: fileUrl,
        };
    }
    if (fileType === "adminId") {
        updateData.adminProfile = {
            ...(isRecord(setup.adminProfile) ? setup.adminProfile : {}),
            adminIdUrl: fileUrl,
        };
    }
    if (Object.keys(updateData).length > 0) {
        await prisma_1.prisma.schoolSetup.update({
            where: { schoolId: school.id },
            data: updateData,
        });
    }
    return {
        success: true,
        message: "File uploaded successfully",
        data: {
            fileUrl,
            fileName,
            type: fileType,
        },
    };
};
exports.saveSetupUpload = saveSetupUpload;
const completeSetup = async (userId, confirmAccurate) => {
    if (!confirmAccurate) {
        throw { status: 422, message: "confirmAccurate must be true" };
    }
    const school = await (0, school_context_1.getUserSchool)(userId);
    const setup = school.setup || (await ensureSetup(school.id));
    if (!setup.schoolInfo || !setup.schoolProfile || !setup.verification || !setup.adminProfile || !setup.security) {
        throw { status: 422, message: "All required setup steps must be completed before finalizing setup" };
    }
    validateSchoolInfo(setup.schoolInfo);
    validateSchoolProfile(setup.schoolProfile);
    validateVerification(setup.verification);
    validateAdminProfile(setup.adminProfile);
    validateSecurity(setup.security);
    const schoolInfo = setup.schoolInfo;
    const completedAt = new Date();
    await prisma_1.prisma.$transaction(async (tx) => {
        await tx.school.update({
            where: { id: school.id },
            data: {
                name: schoolInfo.schoolName,
                email: schoolInfo.schoolEmail,
                phoneNumber: schoolInfo.schoolPhone,
                streetAddress: schoolInfo.streetAddress,
                city: schoolInfo.city,
                state: schoolInfo.state,
                localGovernment: schoolInfo.localGovernmentArea || null,
            },
        });
        await tx.schoolSetup.update({
            where: { schoolId: school.id },
            data: {
                completed: true,
                currentStep: 6,
                completedAt,
            },
        });
    });
    return {
        success: true,
        message: "School setup completed successfully",
        data: {
            schoolId: school.id,
            completed: true,
            currentStep: 6,
            completedAt,
        },
    };
};
exports.completeSetup = completeSetup;
