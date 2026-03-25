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
const joi_1 = __importDefault(require("joi"));
const authService = __importStar(require("../services/authService"));
const auth_1 = require("../middleware/auth");
const router = express_1.default.Router();
router.post("/register", async (req, res) => {
    const schema = joi_1.default.object({
        fullName: joi_1.default.string().trim().required(),
        email: joi_1.default.string().email().required(),
        phoneNumber: joi_1.default.string().trim().required(),
        password: joi_1.default.string().min(8).required(),
    });
    const { error, value } = schema.validate(req.body);
    if (error) {
        return res.status(400).json({ success: false, message: error.message });
    }
    try {
        const result = await authService.register(value);
        return res.status(201).json(result);
    }
    catch (err) {
        return res.status(err.status || 500).json({ success: false, message: err.message || err });
    }
});
router.post("/login", async (req, res) => {
    const schema = joi_1.default.object({
        email: joi_1.default.string().email(),
        phone: joi_1.default.string().trim(),
        password: joi_1.default.string().required(),
    }).or("email", "phone");
    const { error, value } = schema.validate(req.body);
    if (error) {
        return res.status(400).json({ success: false, message: error.message });
    }
    try {
        return res.json(await authService.login({ email: value.email, phone: value.phone }, value.password));
    }
    catch (err) {
        return res.status(err.status || 500).json({ success: false, message: err.message || err });
    }
});
router.post("/refresh", async (req, res) => {
    const schema = joi_1.default.object({
        refreshToken: joi_1.default.string().required(),
    });
    const { error, value } = schema.validate(req.body);
    if (error) {
        return res.status(400).json({ success: false, message: error.message });
    }
    try {
        return res.json(await authService.refresh(value.refreshToken));
    }
    catch (err) {
        return res.status(err.status || 500).json({ success: false, message: err.message || err });
    }
});
router.post("/logout", auth_1.authMiddleware, async (req, res) => {
    const schema = joi_1.default.object({
        refreshToken: joi_1.default.string().optional(),
    });
    const { error, value } = schema.validate(req.body);
    if (error) {
        return res.status(400).json({ success: false, message: error.message });
    }
    try {
        return res.json(await authService.logout(req.user.id, value.refreshToken));
    }
    catch (err) {
        return res.status(err.status || 500).json({ success: false, message: err.message || err });
    }
});
router.post("/verify-school", async (req, res) => {
    const schema = joi_1.default.object({
        schoolId: joi_1.default.string().required(),
        code: joi_1.default.string().required(),
    });
    const { error, value } = schema.validate(req.body);
    if (error) {
        return res.status(400).json({ success: false, message: error.message });
    }
    try {
        return res.json(await authService.verifySchool(value.schoolId, value.code));
    }
    catch (err) {
        return res.status(err.status || 500).json({ success: false, message: err.message || err });
    }
});
router.get("/me", auth_1.authMiddleware, async (req, res) => {
    try {
        return res.json(await authService.me(req.user.id));
    }
    catch (err) {
        return res.status(err.status || 500).json({ success: false, message: err.message || err });
    }
});
exports.default = router;
