import fs from "fs/promises";
import path from "path";
import { prisma } from "../prisma";
import { getUserSchool } from "../utils/school-context";

const SETUP_KEYS = ["schoolInfo", "schoolProfile", "verification", "adminProfile", "security"] as const;
const STEP_KEY_MAP: Record<number, (typeof SETUP_KEYS)[number]> = {
  1: "schoolInfo",
  2: "schoolProfile",
  3: "verification",
  4: "adminProfile",
  5: "security",
};

type SetupKey = (typeof SETUP_KEYS)[number];

const isRecord = (value: unknown): value is Record<string, any> => {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};

const ensureSetup = async (schoolId: string) => {
  return prisma.schoolSetup.upsert({
    where: { schoolId },
    update: {},
    create: {
      schoolId,
      currentStep: 1,
      completed: false,
    },
  });
};

const normalizeSetupResponse = (setup: {
  schoolId: string;
  currentStep: number;
  completed: boolean;
  startedAt: Date;
  lastSavedAt: Date;
  completedAt: Date | null;
  schoolInfo: any;
  schoolProfile: any;
  verification: any;
  adminProfile: any;
  security: any;
}) => ({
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

const validateSchoolInfo = (data: unknown) => {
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

const validateSchoolProfile = (data: unknown) => {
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

const validateVerification = (data: unknown) => {
  if (!isRecord(data)) {
    throw { status: 422, message: "verification must be an object" };
  }
};

const validateAdminProfile = (data: unknown) => {
  if (!isRecord(data)) {
    throw { status: 422, message: "adminProfile must be an object" };
  }
};

const validateSecurity = (data: unknown) => {
  if (!isRecord(data)) {
    throw { status: 422, message: "security must be an object" };
  }

  if (typeof data.passwordSet !== "boolean") {
    throw { status: 422, message: "security.passwordSet is required" };
  }
};

const validateSetupPayload = (key: SetupKey, data: unknown) => {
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

export const getSetup = async (userId: string) => {
  const school = await getUserSchool(userId);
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

export const saveSetupStep = async (
  userId: string,
  payload: { step: number; key: SetupKey; data: Record<string, any> }
) => {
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

  const school = await getUserSchool(userId);
  const setup = school.setup || (await ensureSetup(school.id));
  const currentStep = Math.max(setup.currentStep, Math.min(payload.step + 1, 6));

  const updated = await prisma.schoolSetup.update({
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

export const saveSetupUpload = async (
  userId: string,
  fileType: "schoolLogo" | "cacCertificate" | "adminId",
  fileName: string,
  fileBuffer: Buffer
) => {
  const school = await getUserSchool(userId);
  const setup = school.setup || (await ensureSetup(school.id));
  const uploadsDir = path.join(process.cwd(), "uploads", "school-setup", school.id);
  const safeFileName = `${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const filePath = path.join(uploadsDir, safeFileName);
  const fileUrl = `/uploads/school-setup/${school.id}/${safeFileName}`;

  await fs.mkdir(uploadsDir, { recursive: true });
  await fs.writeFile(filePath, fileBuffer);

  const updateData: Record<string, any> = {};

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
    await prisma.schoolSetup.update({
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

export const completeSetup = async (userId: string, confirmAccurate: boolean) => {
  if (!confirmAccurate) {
    throw { status: 422, message: "confirmAccurate must be true" };
  }

  const school = await getUserSchool(userId);
  const setup = school.setup || (await ensureSetup(school.id));

  if (!setup.schoolInfo || !setup.schoolProfile || !setup.verification || !setup.adminProfile || !setup.security) {
    throw { status: 422, message: "All required setup steps must be completed before finalizing setup" };
  }

  validateSchoolInfo(setup.schoolInfo);
  validateSchoolProfile(setup.schoolProfile);
  validateVerification(setup.verification);
  validateAdminProfile(setup.adminProfile);
  validateSecurity(setup.security);

  const schoolInfo = setup.schoolInfo as Record<string, any>;
  const completedAt = new Date();

  await prisma.$transaction(async (tx) => {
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
