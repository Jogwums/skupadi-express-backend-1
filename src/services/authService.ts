import jwt from "jsonwebtoken";
import { prisma } from "../prisma";
import { comparePassword, hashPassword } from "../utils/password";
import { SchoolStaffRole, UserStatus, UserRole } from "@prisma/client";

const JWT_SECRET = process.env.JWT_SECRET || "secret";
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "refresh_secret";
const ACCESS_EXPIRES = process.env.ACCESS_TOKEN_EXPIRES_IN || "1h";
const REFRESH_EXPIRES = process.env.REFRESH_TOKEN_EXPIRES_IN || "7d";
const ACCESS_EXPIRES_SECONDS = 3600;
const DEFAULT_SCHOOL_NAME = "School Setup In Progress";

const getRefreshTokenExpiry = () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

const splitFullName = (fullName: string) => {
  const names = fullName.trim().split(/\s+/);
  const firstName = names.shift() || fullName.trim();
  const lastName = names.join(" ");

  return { firstName, lastName };
};

const issueTokens = async (user: { id: string; email: string; role: string }) => {
  const payload = { sub: user.id, email: user.email, role: user.role };
  const accessToken = jwt.sign(payload, JWT_SECRET, { expiresIn: ACCESS_EXPIRES });
  const refreshToken = jwt.sign(payload, JWT_REFRESH_SECRET, { expiresIn: REFRESH_EXPIRES });

  await prisma.refreshToken.create({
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


const getPrimarySchoolLink = async (userId: string) => {
  // 1. Try OWNER first
  let staffLink = await prisma.schoolStaff.findFirst({
    where: {
      userId,
      role: SchoolStaffRole.OWNER,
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
    staffLink = await prisma.schoolStaff.findFirst({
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

const ensureSchoolSetup = async (schoolId: string) => {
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

const buildNormalizedAuthPayload = async (
  userId: string,
  options?: { includeTokens?: boolean }
) => {
  const user = await prisma.user.findUnique({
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

  const data: Record<string, unknown> = {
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

export const register = async (dto: {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
}) => {
  const existingUser = await prisma.user.findUnique({ where: { email: dto.email } });
  if (existingUser) {
    throw { status: 409, message: "User already exists with this email" };
  }

  const { firstName, lastName } = splitFullName(dto.fullName);
  const hashedPassword = await hashPassword(dto.password);

  const createdUser = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: dto.email,
        phoneNumber: dto.phoneNumber,
        password: hashedPassword,
        firstName,
        lastName,
        role: UserRole.OWNER,
        status: UserStatus.ACTIVE,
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
        role: SchoolStaffRole.OWNER,
        isOwner: true,
        status: UserStatus.ACTIVE,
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

export const login = async (identifier: { email?: string; phone?: string }, password: string) => {
  const normalizedEmail = identifier.email?.trim().toLowerCase();
  const normalizedPhone = identifier.phone?.trim();

  if (!normalizedEmail && !normalizedPhone) {
    throw { status: 400, message: "Email or phone number is required" };
  }

  const user = await prisma.user.findUnique({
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

  const isValidPassword = await comparePassword(password, user.password);
  if (!isValidPassword) {
    throw { status: 401, message: "Invalid credentials" };
  }

  return {
    success: true,
    message: "Login successful",
    data: await buildNormalizedAuthPayload(user.id, { includeTokens: true }),
  };
};

export const refresh = async (refreshToken: string) => {
  try {
    const payload = jwt.verify(refreshToken, JWT_REFRESH_SECRET) as jwt.JwtPayload;
    const stored = await prisma.refreshToken.findUnique({ where: { token: refreshToken } });

    if (!stored || stored.isRevoked || stored.expiresAt < new Date()) {
      throw new Error("Invalid token");
    }

    const user = await prisma.user.findUnique({
      where: { id: String(payload.sub) },
      select: { id: true, email: true, role: true },
    });

    if (!user) {
      throw new Error("User not found");
    }

    await prisma.refreshToken.update({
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
  } catch {
    throw { status: 401, message: "Invalid refresh token" };
  }
};

export const logout = async (userId: string, refreshToken?: string) => {
  if (refreshToken) {
    await prisma.refreshToken.updateMany({
      where: { token: refreshToken, userId },
      data: { isRevoked: true },
    });
  } else {
    await prisma.refreshToken.updateMany({
      where: { userId },
      data: { isRevoked: true },
    });
  }

  return {
    success: true,
    message: "Logged out",
  };
};

export const verifySchool = async (schoolId: string, code: string) => {
  const school = await prisma.school.findUnique({ where: { id: schoolId } });
  if (!school) {
    throw { status: 404, message: "School not found" };
  }

  if (school.verificationCode !== code) {
    throw { status: 400, message: "Invalid code" };
  }

  const updated = await prisma.school.update({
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

export const me = async (userId: string) => {
  return {
    success: true,
    data: await buildNormalizedAuthPayload(userId),
  };
};
