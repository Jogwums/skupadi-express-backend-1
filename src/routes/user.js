"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const prisma_1 = require("../prisma");
const password_1 = require("../utils/password");
const router = (0, express_1.Router)();
router.post("/", async (req, res) => {
    try {
        const { email, password, firstName, lastName, phoneNumber } = req.body;
        if (!email || !password) {
            return res.status(400).json({ message: "Email & password required" });
        }
        const exists = await prisma_1.prisma.user.findUnique({ where: { email } });
        if (exists)
            return res.status(409).json({ message: "User already exists" });
        const hashed = await (0, password_1.hashPassword)(password);
        const user = await prisma_1.prisma.user.create({
            data: {
                email,
                password: hashed,
                firstName,
                lastName,
                phoneNumber,
            },
        });
        res.status(201).json({ message: "User created", user });
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ message: "Server error" });
    }
});
exports.default = router;
