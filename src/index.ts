import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import path from "path";
import authRoutes from "./routes/auth";
import { prisma } from "./prisma";
import userRoutes from "./routes/user";
import schoolClassRoutes from "./routes/school-classes";
import studentRoutes from "./routes/students";
import paymentStructureRoutes from "./routes/payment-structures";
import invoiceRoutes from "./routes/invoices";
import dashboardRoutes from "./routes/dashboard";
import schoolRoutes from "./routes/schools";

dotenv.config();

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

app.use((req, res, next) => {
  console.log(`Incoming: ${req.method} ${req.url}`);
  next();
});

app.use("/auth", authRoutes);
app.use("/schools", schoolRoutes);
app.use("/school-classes", schoolClassRoutes);
app.use("/students", studentRoutes);
app.use("/payment-structures", paymentStructureRoutes);
app.use("/invoices", invoiceRoutes);
app.use("/dashboard", dashboardRoutes);

app.get("/", (req, res) => res.json({ message: "Skupadi API running" }));

app.use("/users", userRoutes);

const port = process.env.PORT || 4000;
app.listen(port, async () => {
  console.log(`API listening on ${port}`);
  // optional: try DB connection
  try {
    await prisma.$connect();
    console.log("Database connected");
  } catch (err) {
    console.error("Prisma connect error:", err);
  }

  prisma.$connect()
  .then(() => console.log("Database connected"))
  .catch((err) => {
    console.error("❌ Prisma failed to connect:", err);
    process.exit(1);
  });

  
});

app.use((err, req, res, next) => {
  console.error("🔥 SERVER ERROR:", err);
  res.status(500).json({ error: err.message });
});

