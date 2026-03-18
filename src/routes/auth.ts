import express from "express";
import * as authService from "../services/authService";
import Joi from "joi";

import { authMiddleware } from "../middleware/auth";

const router = express.Router();

// register basic
router.post("/register/school-basic", async (req, res) => {
  const schema = Joi.object({
    schoolName: Joi.string().required(),
    schoolEmail: Joi.string().email().required(),
    schoolPhone: Joi.string().required(),
    state: Joi.string().required(),
    city: Joi.string().required(),
    street: Joi.string().required(),
    lga: Joi.string().optional()
  });
  const { error, value } = schema.validate(req.body);
  if (error) return res.status(400).json({ message: error.message });

  try {
    const r = await authService.registerSchoolBasic(value);
    res.json(r);
  } catch (err: any) { res.status(err.status || 500).json({ message: err.message || err }); }
});

// owner info step
router.post("/register/owner-info", async (req, res) => {
  const schema = Joi.object({
    schoolId: Joi.string().required(),
    fullName: Joi.string().required(),
    email: Joi.string().email().required(),
    phone: Joi.string().required(),
    password: Joi.string().min(8).required(),
    bvn: Joi.string().optional(),
    bankName: Joi.string().optional(),
    accountNumber: Joi.string().optional()
  });
  const { error, value } = schema.validate(req.body);
  if (error) return res.status(400).json({ message: error.message });

  try {
    const r = await authService.submitOwnerInfo(value);
    res.json(r);
  } catch (err: any) { res.status(err.status || 500).json({ message: err.message || err }); }
});

// login
router.post("/login", async (req, res) => {
  const schema = Joi.object({ email: Joi.string().email().required(), password: Joi.string().required() });
  const { error, value } = schema.validate(req.body);
  if (error) return res.status(400).json({ message: error.message });
  try {
    const r = await authService.login(value.email, value.password);
    res.json(r);
  } catch (err: any) { res.status(err.status || 500).json({ message: err.message || err }); }
});

// refresh
router.post("/refresh", async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) return res.status(400).json({ message: "refreshToken required" });
  try {
    const r = await authService.refresh(refreshToken);
    res.json(r);
  } catch (err: any) { res.status(err.status || 500).json({ message: err.message || err }); }
});

// logout
router.post("/logout", async (req, res) => {
  const { userId, refreshToken } = req.body;
  if (!userId) return res.status(400).json({ message: "userId required" });
  try {
    const r = await authService.logout(userId, refreshToken);
    res.json(r);
  } catch (err: any) { res.status(err.status || 500).json({ message: err.message || err }); }
});

// verify
router.post("/verify-school", async (req, res) => {
  const { schoolId, code } = req.body;
  if (!schoolId || !code) return res.status(400).json({ message: "schoolId and code required" });
  try {
    const r = await authService.verifySchool(schoolId, code);
    res.json(r);
  } catch (err: any) { res.status(err.status || 500).json({ message: err.message || err }); }
});

router.get("/me", authMiddleware, async (req, res) => {
  res.json(await authService.me(req.user.id));
});
export default router;
