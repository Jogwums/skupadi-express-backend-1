"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
const auth_1 = __importDefault(require("./routes/auth"));
const prisma_1 = require("./prisma");
const user_1 = __importDefault(require("./routes/user"));
const school_classes_1 = __importDefault(require("./routes/school-classes"));
const students_1 = __importDefault(require("./routes/students"));
const payment_structures_1 = __importDefault(require("./routes/payment-structures"));
const invoices_1 = __importDefault(require("./routes/invoices"));
const dashboard_1 = __importDefault(require("./routes/dashboard"));
const schools_1 = __importDefault(require("./routes/schools"));
dotenv_1.default.config();
const app = (0, express_1.default)();
app.use((0, helmet_1.default)());
app.use((0, cors_1.default)());
app.use(express_1.default.json());
app.use("/uploads", express_1.default.static(path_1.default.join(process.cwd(), "uploads")));
app.use((req, res, next) => {
    console.log(`Incoming: ${req.method} ${req.url}`);
    next();
});
app.use("/auth", auth_1.default);
app.use("/schools", schools_1.default);
app.use("/school-classes", school_classes_1.default);
app.use("/students", students_1.default);
app.use("/payment-structures", payment_structures_1.default);
app.use("/invoices", invoices_1.default);
app.use("/dashboard", dashboard_1.default);
app.get("/", (req, res) => res.json({ message: "Skupadi API running" }));
app.use("/users", user_1.default);
const port = process.env.PORT || 4000;
app.listen(port, async () => {
    console.log(`API listening on ${port}`);
    // optional: try DB connection
    try {
        await prisma_1.prisma.$connect();
        console.log("Database connected");
    }
    catch (err) {
        console.error("Prisma connect error:", err);
    }
    prisma_1.prisma.$connect()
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
