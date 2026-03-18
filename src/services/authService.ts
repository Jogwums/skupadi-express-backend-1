import jwt from "jsonwebtoken";
import { prisma } from "../prisma";
import { hashPassword, comparePassword } from "../utils/password";
import { generateVerificationCode } from "../utils/generate-code";

const JWT_SECRET = process.env.JWT_SECRET || "secret";
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "refresh_secret";
const ACCESS_EXPIRES = process.env.ACCESS_TOKEN_EXPIRES_IN || "15m";
const REFRESH_EXPIRES = process.env.REFRESH_TOKEN_EXPIRES_IN || "7d";

export const registerSchoolBasic = async (dto: {
  schoolName: string;
  schoolEmail: string;
  schoolPhone: string;
  state: string;
  city: string;
  street: string;
  lga?: string;
}) => {
  // 1. Prevent duplicate schools
  const existing = await prisma.school.findUnique({
    where: { email: dto.schoolEmail }
  });

  if (existing) {
    throw { status: 409, message: "School email already exists" };
  }

  // 2. Generate verification code
  const code = generateVerificationCode();

  // 3. Create school WITHOUT owner
  const school = await prisma.school.create({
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

export const submitOwnerInfo = async (dto: {
  schoolId: string;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  bvn?: string;
  bankName?: string;
  accountNumber?: string;
}) => {
  const school = await prisma.school.findUnique({ where: { id: dto.schoolId } });
  if (!school) throw { status: 404, message: "School not found" };

  const existingUser = await prisma.user.findUnique({ where: { email: dto.email } });
  if (existingUser) throw { status: 409, message: "User already exists with this email" };

  const hashed = await hashPassword(dto.password);
  const names = dto.fullName.trim().split(" ");
  const firstName = names.shift() || dto.fullName;
  const lastName = names.join(" ") || "";

  const result = await prisma.$transaction(async (tx) => {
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
  const accessToken = jwt.sign(payload, JWT_SECRET, { expiresIn: ACCESS_EXPIRES });
  const refreshToken = jwt.sign(payload, JWT_REFRESH_SECRET, { expiresIn: REFRESH_EXPIRES });

  await prisma.refreshToken.create({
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

export const login = async (email: string, password: string) => {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw { status: 401, message: "Invalid credentials" };

  const ok = await comparePassword(password, user.password);
  if (!ok) throw { status: 401, message: "Invalid credentials" };

  // update lastLoginAt if you have that field
  // generate tokens
  const payload = { sub: user.id, email: user.email, role: user.role };
  const accessToken = jwt.sign(payload, JWT_SECRET, { expiresIn: ACCESS_EXPIRES });
  const refreshToken = jwt.sign(payload, JWT_REFRESH_SECRET, { expiresIn: REFRESH_EXPIRES });

  await prisma.refreshToken.create({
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

export const refresh = async (refreshToken: string) => {
  try {
    const payload: any = jwt.verify(refreshToken, JWT_REFRESH_SECRET);
    // check DB
    const stored = await prisma.refreshToken.findUnique({ where: { token: refreshToken } });
    if (!stored || stored.isRevoked || stored.expiresAt < new Date()) throw { status: 401, message: "Invalid token" };

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw { status: 401, message: "User not found" };

    // revoke old token & issue new refresh + access
    await prisma.refreshToken.update({ where: { id: stored.id }, data: { isRevoked: true } });

    const newPayload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = jwt.sign(newPayload, JWT_SECRET, { expiresIn: ACCESS_EXPIRES });
    const newRefresh = jwt.sign(newPayload, JWT_REFRESH_SECRET, { expiresIn: REFRESH_EXPIRES });

    await prisma.refreshToken.create({
      data: { token: newRefresh, userId: user.id, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) }
    });

    return { accessToken, refreshToken: newRefresh };
  } catch (err) {
    throw { status: 401, message: "Invalid refresh token" };
  }
};

export const logout = async (userId: string, refreshToken?: string) => {
  if (refreshToken) {
    await prisma.refreshToken.updateMany({ where: { token: refreshToken, userId }, data: { isRevoked: true } });
  } else {
    await prisma.refreshToken.updateMany({ where: { userId }, data: { isRevoked: true } });
  }
  return { message: "Logged out" };
};

export const verifySchool = async (schoolId: string, code: string) => {
  const school = await prisma.school.findUnique({ where: { id: schoolId } });
  if (!school) throw { status: 404, message: "School not found" };
  if (school.verificationCode !== code) throw { status: 400, message: "Invalid code" };

  const updated = await prisma.school.update({
    where: { id: schoolId },
    data: { status: "ACTIVE", verifiedAt: new Date(), verificationCode: null }
  });

  return { school: { id: updated.id, name: updated.name, status: updated.status } };
};

export const me = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
    },
  });

  if (!user) throw { status: 401, message: "Unauthorized" };
  return user;
};
