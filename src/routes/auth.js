"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const authService = __importStar(require("../services/authService"));
const joi_1 = __importDefault(require("joi"));
const auth_1 = require("../middleware/auth");
const router = express_1.default.Router();
// register basic
router.post("/register/school-basic", async (req, res) => {
    const schema = joi_1.default.object({
        schoolName: joi_1.default.string().required(),
        schoolEmail: joi_1.default.string().email().required(),
        schoolPhone: joi_1.default.string().required(),
        state: joi_1.default.string().required(),
        city: joi_1.default.string().required(),
        street: joi_1.default.string().required(),
        lga: joi_1.default.string().optional()
    });
    const { error, value } = schema.validate(req.body);
    if (error)
        return res.status(400).json({ message: error.message });
    try {
        const r = await authService.registerSchoolBasic(value);
        res.json(r);
    }
    catch (err) {
        res.status(err.status || 500).json({ message: err.message || err });
    }
});
// owner info step
router.post("/register/owner-info", async (req, res) => {
    const schema = joi_1.default.object({
        schoolId: joi_1.default.string().required(),
        fullName: joi_1.default.string().required(),
        email: joi_1.default.string().email().required(),
        phone: joi_1.default.string().required(),
        password: joi_1.default.string().min(8).required(),
        bvn: joi_1.default.string().optional(),
        bankName: joi_1.default.string().optional(),
        accountNumber: joi_1.default.string().optional()
    });
    const { error, value } = schema.validate(req.body);
    if (error)
        return res.status(400).json({ message: error.message });
    try {
        const r = await authService.submitOwnerInfo(value);
        res.json(r);
    }
    catch (err) {
        res.status(err.status || 500).json({ message: err.message || err });
    }
});
// login
router.post("/login", async (req, res) => {
    const schema = joi_1.default.object({ email: joi_1.default.string().email().required(), password: joi_1.default.string().required() });
    const { error, value } = schema.validate(req.body);
    if (error)
        return res.status(400).json({ message: error.message });
    try {
        const r = await authService.login(value.email, value.password);
        res.json(r);
    }
    catch (err) {
        res.status(err.status || 500).json({ message: err.message || err });
    }
});
// refresh
router.post("/refresh", async (req, res) => {
    const { refreshToken } = req.body;
    if (!refreshToken)
        return res.status(400).json({ message: "refreshToken required" });
    try {
        const r = await authService.refresh(refreshToken);
        res.json(r);
    }
    catch (err) {
        res.status(err.status || 500).json({ message: err.message || err });
    }
});
// logout
router.post("/logout", async (req, res) => {
    const { userId, refreshToken } = req.body;
    if (!userId)
        return res.status(400).json({ message: "userId required" });
    try {
        const r = await authService.logout(userId, refreshToken);
        res.json(r);
    }
    catch (err) {
        res.status(err.status || 500).json({ message: err.message || err });
    }
});
// verify
router.post("/verify-school", async (req, res) => {
    const { schoolId, code } = req.body;
    if (!schoolId || !code)
        return res.status(400).json({ message: "schoolId and code required" });
    try {
        const r = await authService.verifySchool(schoolId, code);
        res.json(r);
    }
    catch (err) {
        res.status(err.status || 500).json({ message: err.message || err });
    }
});
router.get("/me", auth_1.authMiddleware, async (req, res) => {
    res.json(await authService.me(req.user.id));
});
exports.default = router;
