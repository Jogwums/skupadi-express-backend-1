import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  // var __prisma?: PrismaClient;
}

console.log("⚡ prisma.ts loaded");

const prisma =
  global.__prisma ||
  new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "info", "warn", "error"]
        : ["error"],
  });

if (process.env.NODE_ENV === "development") {
  global.__prisma = prisma;
}

export { prisma };
