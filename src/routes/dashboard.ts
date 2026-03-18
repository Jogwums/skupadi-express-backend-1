import { Router } from "express";
import { authMiddleware, AuthRequest } from "../middleware/auth";
import { prisma } from "../prisma";
import { getUserSchoolId } from "../utils/school-context";

const router = Router();

const getRangeStart = (range?: string) => {
  const now = new Date();
  const start = new Date(now);

  switch (range) {
    case "30days":
      start.setDate(now.getDate() - 30);
      break;
    case "3months":
      start.setMonth(now.getMonth() - 3);
      break;
    case "6months":
      start.setMonth(now.getMonth() - 6);
      break;
    case "year":
      start.setFullYear(now.getFullYear(), 0, 1);
      break;
    case "7days":
    default:
      start.setDate(now.getDate() - 7);
      break;
  }

  return start;
};

router.get("/", authMiddleware, async (req: AuthRequest, res) => {
  try {
    const schoolId = await getUserSchoolId(req.user!.id);
    const range = typeof req.query.range === "string" ? req.query.range : "7days";
    const rangeStart = getRangeStart(range);
    const now = new Date();

    const [studentsCount, invoices, recentStudents] = await Promise.all([
      prisma.student.count({
        where: { schoolId },
      }),
      prisma.invoice.findMany({
        where: { schoolId },
        include: {
          student: {
            include: { class: true },
          },
          class: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.student.findMany({
        where: {
          schoolId,
          createdAt: { gte: rangeStart },
        },
        include: {
          class: true,
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
    ]);

    const rangedInvoices = invoices.filter((invoice) => new Date(invoice.createdAt) >= rangeStart);
    const totalInvoiceAmount = rangedInvoices.reduce((sum, invoice) => sum + Number(invoice.totalAmount), 0);
    const outstandingAmount = rangedInvoices
      .filter((invoice) => invoice.status !== "PAID")
      .reduce((sum, invoice) => sum + Number(invoice.totalAmount), 0);
    const paidAmount = rangedInvoices
      .filter((invoice) => invoice.status === "PAID")
      .reduce((sum, invoice) => sum + Number(invoice.totalAmount), 0);
    const overdueInvoices = invoices.filter(
      (invoice) =>
        invoice.status !== "PAID" &&
        invoice.status !== "CANCELLED" &&
        new Date(invoice.dueDate) < now
    );

    const collectionRate = totalInvoiceAmount > 0 ? (paidAmount / totalInvoiceAmount) * 100 : 0;

    const monthlyBuckets = new Map<string, { month: string; collection: number; target: number }>();
    const monthFormatter = new Intl.DateTimeFormat("en-US", { month: "short" });
    const monthKeyFormatter = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit" });

    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = monthKeyFormatter.format(d);
      monthlyBuckets.set(key, {
        month: monthFormatter.format(d),
        collection: 0,
        target: 0,
      });
    }

    invoices.forEach((invoice) => {
      const issueDate = new Date(invoice.issueDate);
      const key = monthKeyFormatter.format(new Date(issueDate.getFullYear(), issueDate.getMonth(), 1));

      if (!monthlyBuckets.has(key)) {
        return;
      }

      const bucket = monthlyBuckets.get(key)!;
      bucket.target += Number(invoice.totalAmount);
      if (invoice.status === "PAID") {
        bucket.collection += Number(invoice.totalAmount);
      }
    });

    const invoiceStatusCounts = {
      Paid: invoices.filter((invoice) => invoice.status === "PAID").length,
      Pending: invoices.filter((invoice) => invoice.status === "PENDING" || invoice.status === "DRAFT").length,
      Overdue: overdueInvoices.length,
    };

    const totalInvoices = invoices.length || 1;
    const invoiceStatusData = Object.entries(invoiceStatusCounts).map(([name, count]) => ({
      name,
      count,
      value: Number(((count / totalInvoices) * 100).toFixed(1)),
    }));

    const classBreakdownMap = new Map<
      string,
      { class: string; level: string; invoiced: number; paid: number; pending: number }
    >();

    invoices.forEach((invoice) => {
      const className = invoice.class?.name || invoice.student?.class?.name || "Unknown";
      const level = invoice.class?.level || invoice.student?.class?.level || "other";
      const item = classBreakdownMap.get(className) || {
        class: className,
        level,
        invoiced: 0,
        paid: 0,
        pending: 0,
      };

      item.invoiced += Number(invoice.totalAmount);
      if (invoice.status === "PAID") {
        item.paid += Number(invoice.totalAmount);
      } else {
        item.pending += Number(invoice.totalAmount);
      }

      classBreakdownMap.set(className, item);
    });

    const priorityInvoices = overdueInvoices
      .concat(
        invoices.filter((invoice) => {
          if (invoice.status === "PAID" || invoice.status === "CANCELLED") return false;
          const dueDate = new Date(invoice.dueDate);
          const diff = Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          return diff >= 0 && diff <= 7;
        })
      )
      .slice(0, 10)
      .map((invoice) => ({
        id: invoice.invoiceNumber,
        studentName: `${invoice.student.firstName} ${invoice.student.lastName}`.trim(),
        studentId: invoice.student.studentNumber,
        amount: Number(invoice.totalAmount),
        dueDate: invoice.dueDate,
        issueDate: invoice.issueDate,
        status:
          invoice.status === "PAID"
            ? "paid"
            : new Date(invoice.dueDate) < now
              ? "overdue"
              : "pending",
        class: invoice.class?.name || invoice.student.class?.name || "",
        priority: new Date(invoice.dueDate) < now ? "Overdue" : "Urgent",
      }));

    const recentInvoiceActivities = invoices.slice(0, 5).map((invoice, index) => ({
      id: `invoice-${invoice.id}-${index}`,
      type: "invoice",
      title: invoice.status === "PAID" ? "Payment Received" : "Invoice Created",
      description:
        invoice.status === "PAID"
          ? `${invoice.student.firstName} ${invoice.student.lastName} paid NGN ${Number(invoice.totalAmount).toLocaleString()}`
          : `${invoice.invoiceNumber} created for ${invoice.student.firstName} ${invoice.student.lastName}`,
      time: invoice.createdAt,
      icon: invoice.status === "PAID" ? "Banknote" : "FileText",
      color: invoice.status === "PAID" ? "success" : "accent",
    }));

    const studentActivities = recentStudents.map((student, index) => ({
      id: `student-${student.id}-${index}`,
      type: "student",
      title: "New Student Enrolled",
      description: `${student.firstName} ${student.lastName} added to ${student.class?.name || "a class"}`,
      time: student.createdAt,
      icon: "UserPlus",
      color: "primary",
    }));

    const recentActivity = [...recentInvoiceActivities, ...studentActivities]
      .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
      .slice(0, 8);

    res.json({
      kpis: [
        {
          title: "Total Students",
          value: studentsCount.toLocaleString(),
          icon: "Users",
          color: "primary",
        },
        {
          title: "Outstanding Fees",
          value: `NGN ${outstandingAmount.toLocaleString()}`,
          icon: "Banknote",
          color: "warning",
        },
        {
          title: "Revenue Collected",
          value: `NGN ${paidAmount.toLocaleString()}`,
          icon: "TrendingUp",
          color: "success",
        },
        {
          title: "Collection Rate",
          value: `${collectionRate.toFixed(1)}%`,
          icon: "Target",
          color: "accent",
        },
      ],
      monthlyRevenue: Array.from(monthlyBuckets.values()),
      invoiceStatus: invoiceStatusData,
      payByClass: Array.from(classBreakdownMap.values()),
      priorityInvoices,
      recentActivity,
    });
  } catch (err: any) {
    res.status(err.status || 500).json({ message: err.message || "Failed to load dashboard data" });
  }
});

export default router;
