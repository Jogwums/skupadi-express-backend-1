"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prisma = void 0;
const client_1 = require("@prisma/client");
console.log("⚡ prisma.ts loaded");
const prisma = global.__prisma ||
    new client_1.PrismaClient({
        log: process.env.NODE_ENV === "development"
            ? ["query", "info", "warn", "error"]
            : ["error"],
    });
exports.prisma = prisma;
if (process.env.NODE_ENV === "development") {
    global.__prisma = prisma;
}
