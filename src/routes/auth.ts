import express from "express";
import Joi from "joi";
import * as authService from "../services/authService";
import { authMiddleware } from "../middleware/auth";

const router = express.Router();

router.post("/register", async (req, res) => {
  const schema = Joi.object({
    fullName: Joi.string().trim().required(),
    email: Joi.string().email().required(),
    phoneNumber: Joi.string().trim().required(),
    password: Joi.string().min(8).required(),
  });

  const { error, value } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({ success: false, message: error.message });
  }

  try {
    const result = await authService.register(value);
    return res.status(201).json(result);
  } catch (err: any) {
    return res.status(err.status || 500).json({ success: false, message: err.message || err });
  }
});

router.post("/login", async (req, res) => {
  const schema = Joi.object({
    email: Joi.string().email(),
    phone: Joi.string().trim(),
    password: Joi.string().required(),
  }).or("email", "phone");

  const { error, value } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({ success: false, message: error.message });
  }

  try {
    return res.json(
      await authService.login(
        { email: value.email, phone: value.phone },
        value.password
      )
    );
  } catch (err: any) {
    return res.status(err.status || 500).json({ success: false, message: err.message || err });
  }
});

router.post("/refresh", async (req, res) => {
  const schema = Joi.object({
    refreshToken: Joi.string().required(),
  });

  const { error, value } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({ success: false, message: error.message });
  }

  try {
    return res.json(await authService.refresh(value.refreshToken));
  } catch (err: any) {
    return res.status(err.status || 500).json({ success: false, message: err.message || err });
  }
});

router.post("/logout", authMiddleware, async (req, res) => {
  const schema = Joi.object({
    refreshToken: Joi.string().optional(),
  });

  const { error, value } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({ success: false, message: error.message });
  }

  try {
    return res.json(await authService.logout(req.user.id, value.refreshToken));
  } catch (err: any) {
    return res.status(err.status || 500).json({ success: false, message: err.message || err });
  }
});

router.post("/verify-school", async (req, res) => {
  const schema = Joi.object({
    schoolId: Joi.string().required(),
    code: Joi.string().required(),
  });

  const { error, value } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({ success: false, message: error.message });
  }

  try {
    return res.json(await authService.verifySchool(value.schoolId, value.code));
  } catch (err: any) {
    return res.status(err.status || 500).json({ success: false, message: err.message || err });
  }
});

router.get("/me", authMiddleware, async (req, res) => {
  try {
    return res.json(await authService.me(req.user.id));
  } catch (err: any) {
    return res.status(err.status || 500).json({ success: false, message: err.message || err });
  }
});

export default router;
