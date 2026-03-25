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
const auth_1 = require("../middleware/auth");
const schoolSetupService = __importStar(require("../services/schoolSetupService"));
const router = express_1.default.Router();
const parseMultipartUpload = (req) => {
    const contentType = req.headers["content-type"] || "";
    const boundaryMatch = contentType.match(/boundary=([^;]+)/i);
    if (!boundaryMatch) {
        throw { status: 400, message: "Missing multipart boundary" };
    }
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
    const boundary = `--${boundaryMatch[1]}`;
    const parts = body.toString("binary").split(boundary).slice(1, -1);
    let uploadType = null;
    let fileName = null;
    let fileBuffer = null;
    for (const part of parts) {
        const trimmedPart = part.replace(/^\r\n/, "").replace(/\r\n$/, "");
        const separatorIndex = trimmedPart.indexOf("\r\n\r\n");
        if (separatorIndex === -1) {
            continue;
        }
        const rawHeaders = trimmedPart.slice(0, separatorIndex);
        const rawContent = trimmedPart.slice(separatorIndex + 4);
        const nameMatch = rawHeaders.match(/name="([^"]+)"/i);
        const filenameMatch = rawHeaders.match(/filename="([^"]+)"/i);
        if (!nameMatch) {
            continue;
        }
        const fieldName = nameMatch[1];
        if (fieldName === "type") {
            uploadType = rawContent.replace(/\r\n$/, "");
            continue;
        }
        if (fieldName === "file" && filenameMatch) {
            fileName = filenameMatch[1];
            fileBuffer = Buffer.from(rawContent.replace(/\r\n$/, ""), "binary");
        }
    }
    if (!uploadType || !fileName || !fileBuffer) {
        throw { status: 400, message: "Multipart request must include file and type fields" };
    }
    return {
        type: uploadType,
        fileName,
        fileBuffer,
    };
};
router.get("/setup", auth_1.authMiddleware, async (req, res) => {
    try {
        return res.json(await schoolSetupService.getSetup(req.user.id));
    }
    catch (err) {
        return res.status(err.status || 500).json({ success: false, message: err.message || err });
    }
});
router.patch("/setup", auth_1.authMiddleware, async (req, res) => {
    const schema = joi_1.default.object({
        step: joi_1.default.number().integer().min(1).max(6).required(),
        key: joi_1.default.string()
            .valid("schoolInfo", "schoolProfile", "verification", "adminProfile", "security")
            .required(),
        data: joi_1.default.object().required(),
    });
    const { error, value } = schema.validate(req.body);
    if (error) {
        return res.status(400).json({ success: false, message: error.message });
    }
    try {
        return res.json(await schoolSetupService.saveSetupStep(req.user.id, value));
    }
    catch (err) {
        return res.status(err.status || 500).json({ success: false, message: err.message || err });
    }
});
router.post("/setup/uploads", auth_1.authMiddleware, express_1.default.raw({ type: () => true, limit: "20mb" }), async (req, res) => {
    try {
        const upload = parseMultipartUpload(req);
        if (!["schoolLogo", "cacCertificate", "adminId"].includes(upload.type)) {
            return res.status(400).json({ success: false, message: "Invalid upload type" });
        }
        const result = await schoolSetupService.saveSetupUpload(req.user.id, upload.type, upload.fileName, upload.fileBuffer);
        return res.status(201).json(result);
    }
    catch (err) {
        return res.status(err.status || 500).json({ success: false, message: err.message || err });
    }
});
router.post("/setup/complete", auth_1.authMiddleware, async (req, res) => {
    const schema = joi_1.default.object({
        confirmAccurate: joi_1.default.boolean().valid(true).required(),
    });
    const { error, value } = schema.validate(req.body);
    if (error) {
        return res.status(400).json({ success: false, message: error.message });
    }
    try {
        return res.json(await schoolSetupService.completeSetup(req.user.id, value.confirmAccurate));
    }
    catch (err) {
        return res.status(err.status || 500).json({ success: false, message: err.message || err });
    }
});
exports.default = router;
