import express from "express";
import Joi from "joi";
import { authMiddleware } from "../middleware/auth";
import * as schoolSetupService from "../services/schoolSetupService";

const router = express.Router();

const parseMultipartUpload = (req: express.Request) => {
  const contentType = req.headers["content-type"] || "";
  const boundaryMatch = contentType.match(/boundary=([^;]+)/i);

  if (!boundaryMatch) {
    throw { status: 400, message: "Missing multipart boundary" };
  }

  const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
  const boundary = `--${boundaryMatch[1]}`;
  const parts = body.toString("binary").split(boundary).slice(1, -1);
  let uploadType: string | null = null;
  let fileName: string | null = null;
  let fileBuffer: Buffer | null = null;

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

router.get("/setup", authMiddleware, async (req, res) => {
  try {
    return res.json(await schoolSetupService.getSetup(req.user.id));
  } catch (err: any) {
    return res.status(err.status || 500).json({ success: false, message: err.message || err });
  }
});

router.patch("/setup", authMiddleware, async (req, res) => {
  const schema = Joi.object({
    step: Joi.number().integer().min(1).max(6).required(),
    key: Joi.string()
      .valid("schoolInfo", "schoolProfile", "verification", "adminProfile", "security")
      .required(),
    data: Joi.object().required(),
  });

  const { error, value } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({ success: false, message: error.message });
  }

  try {
    return res.json(await schoolSetupService.saveSetupStep(req.user.id, value));
  } catch (err: any) {
    return res.status(err.status || 500).json({ success: false, message: err.message || err });
  }
});

router.post(
  "/setup/uploads",
  authMiddleware,
  express.raw({ type: () => true, limit: "20mb" }),
  async (req, res) => {
    try {
      const upload = parseMultipartUpload(req);

      if (!["schoolLogo", "cacCertificate", "adminId"].includes(upload.type)) {
        return res.status(400).json({ success: false, message: "Invalid upload type" });
      }

      const result = await schoolSetupService.saveSetupUpload(
        req.user.id,
        upload.type as "schoolLogo" | "cacCertificate" | "adminId",
        upload.fileName,
        upload.fileBuffer
      );

      return res.status(201).json(result);
    } catch (err: any) {
      return res.status(err.status || 500).json({ success: false, message: err.message || err });
    }
  }
);

router.post("/setup/complete", authMiddleware, async (req, res) => {
  const schema = Joi.object({
    confirmAccurate: Joi.boolean().valid(true).required(),
  });

  const { error, value } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({ success: false, message: error.message });
  }

  try {
    return res.json(await schoolSetupService.completeSetup(req.user.id, value.confirmAccurate));
  } catch (err: any) {
    return res.status(err.status || 500).json({ success: false, message: err.message || err });
  }
});

export default router;
